import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';

describe('Context-Aware Repository Analysis Integration Tests', () => {
  const ts = Date.now();
  let user1Token: string;
  let user1Id: string;
  let user2Token: string;

  let mongoProjectId: string;
  let emptyProjectId: string;
  let mongoMissionId: string;

  const ecommerceRepo = 'https://github.com/adityamandre25/Ecommerce';

  beforeAll(async () => {
    // 1. Register User 1
    const res1 = await request(app).post('/api/auth/register').send({
      email: `ecommerce-lead-${ts}@threadback.io`,
      name: 'Aditya Architect',
      password: 'Password123!',
    });
    expect(res1.status).toBe(201);
    user1Token = res1.body.token;
    user1Id = res1.body.user.id;

    // 2. Register User 2 (for isolation tests)
    const res2 = await request(app).post('/api/auth/register').send({
      email: `other-engineer-${ts}@threadback.io`,
      name: 'External Engineer',
      password: 'Password123!',
    });
    expect(res2.status).toBe(201);
    user2Token = res2.body.token;
  });

  it('Creates an Ecommerce project intended for MongoDB', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({
        name: 'Ecommerce Shirt Platform',
        description: 'Microservice platform with shirt catalog stored in MongoDB',
        githubRepo: ecommerceRepo,
      });

    expect(res.status).toBe(201);
    expect(res.body.project).toBeDefined();
    mongoProjectId = res.body.project.id;
  });

  it('Creates a mission with objective and saves an approved MongoDB decision', async () => {
    // Create mission
    const missionRes = await request(app)
      .post('/api/missions')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({
        objective: 'Build Shirt Catalog API with MongoDB persistence',
        projectId: mongoProjectId,
        visibility: 'personal',
      });

    expect(missionRes.status).toBe(201);
    mongoMissionId = missionRes.body.mission.id;

    // Add explicit approved decision to mission
    const decisionRes = await request(app)
      .post(`/api/missions/${mongoMissionId}/decisions`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({
        decision: 'Use MongoDB as primary database for product catalog and shirt collections',
        category: 'decision',
      });

    expect(decisionRes.status).toBe(201);
    expect(decisionRes.body.decision.decision).toContain('MongoDB');
  });

  it('Runs context-aware analysis on adityamandre25/Ecommerce and identifies SQLite vs MongoDB mismatch', async () => {
    const res = await request(app)
      .post('/api/github/analyze')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({
        projectId: mongoProjectId,
        repo: ecommerceRepo,
      });

    expect(res.status).toBe(200);
    const report = res.body.report;
    expect(report).toBeDefined();
    expect(report.repository.fullName).toBe('adityamandre25/Ecommerce');

    // 1. Verify Project Context was loaded successfully
    expect(report.projectContext).toBeDefined();
    expect(report.projectContext.loaded).toBe(true);
    expect(report.projectContext.projectName).toBe('Ecommerce Shirt Platform');
    expect(report.projectContext.decisionsCount).toBeGreaterThanOrEqual(1);

    // 2. Verify Repository Ground Truth Facts
    expect(report.repositoryFacts).toBeDefined();
    expect(report.repositoryFacts.length).toBeGreaterThanOrEqual(1);
    const dbFact = report.repositoryFacts.find((f: any) => f.category === 'database');
    expect(dbFact).toBeDefined();
    expect(dbFact.fact).toContain('SQLite');
    expect(dbFact.status).toBe('EXPERIMENTAL_EXAMPLE');
    expect(dbFact.sourceFiles).toContain('main.py');

    // 3. Verify Context-Aware Mismatch Findings (Task B)
    expect(report.contextFindings).toBeDefined();
    expect(report.contextFindings.length).toBeGreaterThanOrEqual(1);

    const mismatch = report.contextFindings.find(
      (f: any) =>
        f.finding.toLowerCase().includes('sqlite') &&
        f.expectedArchitecture.toLowerCase().includes('mongodb')
    );

    expect(mismatch).toBeDefined();
    expect(mismatch.assessment).toMatch(/POTENTIAL_DRIFT|CONFIRMED_MISMATCH/);
    expect(mismatch.evidence).toBeDefined();
    expect(mismatch.evidence.repositoryFiles).toContain('main.py');
    expect(mismatch.evidence.projectDecisionOrMemory).toContain('MongoDB');
    expect(mismatch.impact).toContain('MongoDB');
    expect(mismatch.recommendation).toContain('MongoDB');
  });

  it('Runs analysis on project with empty context without inventing decisions', async () => {
    // Create an empty project
    const emptyProjRes = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({
        name: 'Empty Scratchpad Project',
        description: '',
      });

    expect(emptyProjRes.status).toBe(201);
    emptyProjectId = emptyProjRes.body.project.id;

    const res = await request(app)
      .post('/api/github/analyze')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({
        projectId: emptyProjectId,
        repo: ecommerceRepo,
      });

    expect(res.status).toBe(200);
    const report = res.body.report;
    expect(report.projectContext.loaded).toBe(false);
    expect(report.projectContext.summaryText).toContain('Project context was not available');
    expect(report.contextFindings).toEqual([]);
  });

  it('Enforces account isolation: User 2 cannot run analysis using User 1 personal project context', async () => {
    const res = await request(app)
      .post('/api/github/analyze')
      .set('Authorization', `Bearer ${user2Token}`)
      .send({
        projectId: mongoProjectId,
        repo: ecommerceRepo,
      });

    expect(res.status).toBe(403);
    expect(res.body.error.message).toContain('permission');
  });

  it('Submits and retrieves feedback associated with the analyzed repository', async () => {
    const fbRes = await request(app)
      .post('/api/github/feedback')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({
        projectId: mongoProjectId,
        targetType: 'repo_analysis',
        targetId: 'adityamandre25/Ecommerce',
        rating: 5,
        comment: 'Accurately detected SQLite vs MongoDB architecture mismatch!',
      });

    expect(fbRes.status).toBe(201);
    expect(fbRes.body.feedback).toBeDefined();
    expect(fbRes.body.feedback.comment).toContain('SQLite vs MongoDB');

    // List feedback for targetId
    const listRes = await request(app)
      .get('/api/github/feedback?targetType=repo_analysis&targetId=adityamandre25/Ecommerce')
      .set('Authorization', `Bearer ${user1Token}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.feedback.length).toBeGreaterThanOrEqual(1);
    expect(listRes.body.feedback[0].targetId).toBe('adityamandre25/Ecommerce');
  });
});
