export type StoredFeedback = {
  id: string;
  text: string;
  date: string;
  rating: number | null;
  source: string;
  userType: string | null;
};

export type RowRejection = {
  row: number;
  id: string;
  reason: string;
};

export type UploadState = {
  error: string | null;
  acceptedCount: number;
  rejectedCount: number;
  skippedEmpty: number;
  accepted: StoredFeedback[];
  rejected: RowRejection[];
};

export const emptyUploadState: UploadState = {
  error: null,
  acceptedCount: 0,
  rejectedCount: 0,
  skippedEmpty: 0,
  accepted: [],
  rejected: [],
};
