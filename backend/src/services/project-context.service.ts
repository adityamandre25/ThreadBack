import { projectRepository } from '../db/repositories/project.repo';
import { missionRepository } from '../db/repositories/mission.repo';
import { decisionRepository } from '../db/repositories/decision.repo';
import { memoryRepository } from '../db/repositories/memory.repo';
import { teamRepository } from '../db/repositories/team.repo';
import { ApiError } from '../utils/api-error';
import { ProjectAnalysisContext } from '../types/repo-analysis.types';

export class ProjectContextService {
  /**
   * Retrieves all persisted context for a project, enforcing context isolation and team permissions.
   * Reads existing records without mutating state or inventing decisions.
   */
  getProjectContext(projectId: string, userId?: string | null): ProjectAnalysisContext {
    const project = projectRepository.getProject(projectId);
    if (!project) {
      throw ApiError.notFound(`Project with ID ${projectId} not found.`);
    }

    // Enforce account & team isolation
    if (project.teamId) {
      if (!userId) {
        throw ApiError.unauthorized('Authentication required to access team projects.');
      }
      const membership = teamRepository.getMembership(project.teamId, userId);
      if (!membership) {
        throw ApiError.forbidden('You are not a member of the team that owns this project.');
      }
    } else if (project.userId && userId && project.userId !== userId) {
      throw ApiError.forbidden('You do not have permission to access this personal project.');
    }

    // 1. Retrieve missions associated with this project
    const missions = missionRepository.listMissions({ projectId });

    // 2. Aggregate mission memories, approved decisions, and incorporated SideQuest findings
    const aggregatedMissions: ProjectAnalysisContext['missions'] = [];
    const approvedDecisions: ProjectAnalysisContext['approvedDecisions'] = [];
    const incorporatedSideQuests: ProjectAnalysisContext['incorporatedSideQuests'] = [];

    for (const mission of missions) {
      const memory = memoryRepository.getMissionMemory(mission.id);
      aggregatedMissions.push({
        id: mission.id,
        objective: mission.objective,
        status: mission.status,
        memory: memory
          ? {
              summary: memory.summary,
              progress: memory.progress,
              decisions: memory.decisions,
              blockers: memory.blockers,
              nextStep: memory.nextStep,
            }
          : null,
      });

      // Retrieve approved technical decisions
      const decisions = decisionRepository.listMissionDecisions(mission.id);
      for (const d of decisions) {
        approvedDecisions.push({
          id: d.id,
          decision: d.decision,
          category: d.category,
          contributorName: d.contributorName,
          createdAt: d.createdAt,
          missionId: mission.id,
        });
      }

      // Retrieve completed SideQuest findings that have been returned/incorporated
      const sideQuests = memoryRepository.getAllSideQuestSummariesByMissionId(mission.id, 10);
      for (const sq of sideQuests) {
        if (
          sq.summary.keyLearnings.length > 0 ||
          sq.summary.decisions.length > 0 ||
          sq.summary.missionRelevance.trim().length > 0
        ) {
          incorporatedSideQuests.push({
            conversationId: sq.conversationId,
            topic: sq.summary.topic,
            keyLearnings: sq.summary.keyLearnings,
            decisions: sq.summary.decisions,
            usefulExamples: sq.summary.usefulExamples,
            missionRelevance: sq.summary.missionRelevance,
          });
        }
      }
    }

    // Check if meaningful context is present
    const hasMeaningfulDecisions = approvedDecisions.length > 0;
    const hasMissionMemories = aggregatedMissions.some(
      (m) => m.memory && (m.memory.decisions.length > 0 || m.memory.summary.trim().length > 0)
    );
    const hasMissionObjectives = aggregatedMissions.some((m) => m.objective.trim().length > 0);
    const hasSideQuests = incorporatedSideQuests.length > 0;
    const hasDescription = Boolean(project.description && project.description.trim().length > 0);

    const hasContext =
      hasMeaningfulDecisions ||
      hasMissionMemories ||
      hasMissionObjectives ||
      hasSideQuests ||
      hasDescription;

    return {
      projectId: project.id,
      projectName: project.name,
      projectDescription: project.description || null,
      missions: aggregatedMissions,
      approvedDecisions,
      incorporatedSideQuests,
      hasContext,
    };
  }
}

export const projectContextService = new ProjectContextService();
