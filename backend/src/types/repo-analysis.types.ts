export interface RepositoryFact {
  category: 'language' | 'database' | 'framework' | 'dependency' | 'architecture';
  fact: string;
  status: 'CONFIRMED' | 'ASSUMPTION' | 'EXPERIMENTAL_EXAMPLE';
  sourceFiles: string[];
  details: string;
}

export type FindingAssessment =
  | 'CONFIRMED_MISMATCH'
  | 'POTENTIAL_DRIFT'
  | 'COMPATIBLE'
  | 'UNVERIFIED_ASSUMPTION';

export type FindingSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';

export interface ContextMismatchFinding {
  id: string;
  finding: string;
  expectedArchitecture: string;
  assessment: FindingAssessment;
  severity: FindingSeverity;
  evidence: {
    repositoryFiles: string[];
    snippetOrDetails?: string;
    projectDecisionOrMemory?: string;
  };
  impact: string;
  recommendation: string;
}

export interface ProjectContextSummary {
  loaded: boolean;
  projectId?: string | null;
  projectName?: string | null;
  missionCount: number;
  decisionsCount: number;
  sideQuestFindingsCount: number;
  summaryText: string;
  decisionsEvaluated: Array<{
    id: string;
    decision: string;
    category: string;
  }>;
}

export interface RepoAnalysisReport {
  repository: {
    name: string;
    fullName: string;
    url: string;
    description: string;
    stars: number;
    defaultBranch: string;
    language: string;
    topics: string[];
  };
  latestCommit: {
    sha: string;
    author: string;
    message: string;
  };
  fileSummary: {
    topLevelCount: number;
    items: string[];
    languages: Record<string, number>;
  };
  architecturalOverview: string;
  keyCategoriesOrModules: string[];
  codeQualityAndPractices: {
    hasDocumentation: boolean;
    hasContributionGuide: boolean;
    hasIssueTemplate: boolean;
    observations: string[];
  };
  threadBackEngineeringInsights: {
    suitabilityForMissions: string;
    recommendedSideQuests: string[];
    driftRisks: string[];
  };
  projectContext?: ProjectContextSummary;
  repositoryFacts?: RepositoryFact[];
  contextFindings?: ContextMismatchFinding[];
  rateLimitStatus?: 'live' | 'rate_limited_cached';
  analyzedAt: string;
}

export interface ProjectAnalysisContext {
  projectId: string;
  projectName: string;
  projectDescription: string | null;
  missions: Array<{
    id: string;
    objective: string;
    status: string;
    memory?: {
      summary: string;
      progress: string;
      decisions: string[];
      blockers: string[];
      nextStep: string;
    } | null;
  }>;
  approvedDecisions: Array<{
    id: string;
    decision: string;
    category: string;
    contributorName: string;
    createdAt: string;
    missionId: string;
  }>;
  incorporatedSideQuests: Array<{
    conversationId: string;
    topic: string;
    keyLearnings: string[];
    decisions: string[];
    usefulExamples: string[];
    missionRelevance: string;
  }>;
  hasContext: boolean;
}
