export const roboticsDocumentPath = '/services/robotics-workbench/document-v1';
export const reviewLimit = 1024 * 1024;

export interface DocumentCommit {
  readonly uri: string;
  readonly base: string;
  readonly content: string;
  readonly bom: boolean;
}

export type DocumentCommitResult = 'saved' | 'conflict' | 'busy' | 'unavailable';

export interface RoboticsDocumentCommit {
  commit(request: DocumentCommit): Promise<DocumentCommitResult>;
}
