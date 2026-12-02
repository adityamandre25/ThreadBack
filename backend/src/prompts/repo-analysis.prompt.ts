import { ProjectAnalysisContext } from '../types/repo-analysis.types';

export interface RepoAnalysisPromptInput {
  repository: {
    fullName: string;
    description: string;
    defaultBranch: string;
    language: string;
    topics: string[];
  };
  fileItems: string[];
  inspectedFiles: Array<{
    path: string;
    content: string;
  }>;
  projectContext?: ProjectAnalysisContext | null;
}

export const BASE_REPO_ANALYSIS_INSTRUCTION = `You are ThreadBack Repository & Architecture Inspector, an expert software architecture analyzer that performs rigorous, evidence-based code and architecture analysis.

Your task is to analyze a GitHub repository against the currently selected project's saved context (missions, objectives, architectural decisions, technical constraints, and incorporated SideQuest findings).

You must perform two distinct tasks:

### Task A: REPOSITORY INSPECTION (Ground Truth Facts)
- Identify languages, frameworks, dependencies, database technologies, and architecture actually evidenced by the repository.
- Examine actual file contents, configuration, and code evidence (not just filenames or README claims).
- Distinguish confirmed facts from assumptions and isolated experimental examples:
  - "CONFIRMED": Directly backed by production code, build files, or dependencies across the repository.
  - "EXPERIMENTAL_EXAMPLE": A standalone demo, example, prototype, or test script that does not necessarily represent the entire project architecture (e.g., an isolated demo script).
  - "ASSUMPTION": An unverified claim or plausible pattern not definitively evidenced in the code.
- Avoid claiming the entire repository uses a technology merely because an isolated script or file exists.

### Task B: PROJECT-CONTEXT COMPARISON (Reality vs Intended Architecture)
- If project context is provided:
  - Compare the actual repository implementation against saved project requirements and technical decisions.
  - Identify contradictions, missing requirements, potential drift, and compatible implementation choices.
  - For each finding, determine the assessment:
    - "CONFIRMED_MISMATCH": Direct contradiction between approved project architecture and production repository code.
    - "POTENTIAL_DRIFT": Code diverges or uses an alternative technology in an example/script that may not match intended architecture.
    - "COMPATIBLE": Repository adheres to or implements the intended architectural requirement.
    - "UNVERIFIED_ASSUMPTION": Insufficient evidence in the repository to verify compliance.
  - Avoid treating every difference as a defect: distinguish intentional experiments, examples, prototypes, and unrelated code from production architecture.
  - Explain why each mismatch matters (impact).
  - Provide concrete, actionable recommendations.
  - Explicitly cite the relevant repository files AND the project decision or memory supporting each finding.
- If project context was NOT provided or empty:
  - Clearly indicate that project context was unavailable and perform repository-only analysis without inventing decisions.

### Output Format
Respond with ONLY a valid raw JSON object matching this exact schema:
{
  "architecturalOverview": "string",
  "keyCategoriesOrModules": ["string"],
  "codeQualityObservations": ["string"],
  "repositoryFacts": [
    {
      "category": "language" | "database" | "framework" | "dependency" | "architecture",
      "fact": "string",
      "status": "CONFIRMED" | "ASSUMPTION" | "EXPERIMENTAL_EXAMPLE",
      "sourceFiles": ["string"],
      "details": "string"
    }
  ],
  "contextFindings": [
    {
      "id": "FINDING-1",
      "finding": "string",
      "expectedArchitecture": "string",
      "assessment": "CONFIRMED_MISMATCH" | "POTENTIAL_DRIFT" | "COMPATIBLE" | "UNVERIFIED_ASSUMPTION",
      "severity": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO",
      "evidence": {
        "repositoryFiles": ["string"],
        "snippetOrDetails": "string",
        "projectDecisionOrMemory": "string"
      },
      "impact": "string",
      "recommendation": "string"
    }
  ],
  "threadBackEngineeringInsights": {
    "suitabilityForMissions": "string",
    "recommendedSideQuests": ["string"],
    "driftRisks": ["string"]
  }
}
Do NOT wrap your output in markdown code fences or add commentary outside the JSON object.`;

export function buildRepoAnalysisPrompt(input: RepoAnalysisPromptInput): string {
  const sections: string[] = [BASE_REPO_ANALYSIS_INSTRUCTION];

  // 1. Repository Details & File Structure
  const repoMeta = [
    `Repository: ${input.repository.fullName}`,
    `Default Branch: ${input.repository.defaultBranch}`,
    `Primary Language: ${input.repository.language}`,
    `Description: ${input.repository.description || 'No description provided.'}`,
    `Topics/Tags: ${input.repository.topics.join(', ') || 'None'}`,
    `Root Items (${input.fileItems.length}): ${input.fileItems.join(', ')}`,
  ];
  sections.push(`[REPOSITORY METADATA & STRUCTURE]\n${repoMeta.join('\n')}`);

  // 2. Inspected File Contents
  if (input.inspectedFiles.length > 0) {
    const fileBlocks = input.inspectedFiles.map((f) => {
      // Bound file content to prevent prompt overflow
      const truncated = f.content.length > 3000 ? `${f.content.slice(0, 3000)}\n... [truncated]` : f.content;
      return `--- FILE: ${f.path} ---\n${truncated}`;
    });
    sections.push(`[INSPECTED REPOSITORY FILE CONTENTS]\n${fileBlocks.join('\n\n')}`);
  }

  // 3. Project Context
  if (input.projectContext && input.projectContext.hasContext) {
    const ctx = input.projectContext;
    const ctxLines: string[] = [
      `Project Name: ${ctx.projectName}`,
      ctx.projectDescription ? `Project Description: ${ctx.projectDescription}` : '',
    ].filter(Boolean);

    if (ctx.missions.length > 0) {
      ctxLines.push('\nProject Missions & Objectives:');
      for (const m of ctx.missions) {
        ctxLines.push(`  * [${m.status.toUpperCase()}] Objective: ${m.objective}`);
        if (m.memory?.decisions && m.memory.decisions.length > 0) {
          ctxLines.push(`    - Mission Memory Decisions: ${m.memory.decisions.join('; ')}`);
        }
        if (m.memory?.summary) {
          ctxLines.push(`    - Mission Summary: ${m.memory.summary}`);
        }
      }
    }

    if (ctx.approvedDecisions.length > 0) {
      ctxLines.push('\nApproved Technical & Architectural Decisions:');
      for (const d of ctx.approvedDecisions) {
        ctxLines.push(`  * [${d.category.toUpperCase()}] ${d.decision} (by ${d.contributorName})`);
      }
    }

    if (ctx.incorporatedSideQuests.length > 0) {
      ctxLines.push('\nIncorporated SideQuest Findings:');
      for (const sq of ctx.incorporatedSideQuests) {
        ctxLines.push(`  * SideQuest Topic: ${sq.topic}`);
        if (sq.decisions.length > 0) {
          ctxLines.push(`    - Decisions: ${sq.decisions.join('; ')}`);
        }
        if (sq.keyLearnings.length > 0) {
          ctxLines.push(`    - Learnings: ${sq.keyLearnings.join('; ')}`);
        }
        if (sq.missionRelevance) {
          ctxLines.push(`    - Mission Relevance: ${sq.missionRelevance}`);
        }
      }
    }

    sections.push(`[PROJECT CONTEXT & INTENDED ARCHITECTURE]\n${ctxLines.join('\n')}`);
  } else {
    sections.push(
      `[PROJECT CONTEXT]\nNo saved project context, objectives, or decisions are available for this analysis. Perform a repository-only inspection and set contextFindings to empty array.`
    );
  }

  return sections.join('\n\n');
}
