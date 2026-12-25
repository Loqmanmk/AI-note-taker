/** Photos of the board, taken while recording a class. */
export const BOARD_PHOTOS_BUCKET = "board-photos";
export const CLASS_PHOTOS_TABLE = "class_photos";

/** One photo, as the apps show it. */
export type BoardPhoto = { id: string; url: string; atSeconds: number };

/**
 * Where a photo is stored: in the student's own folder (the storage rules only let them reach it),
 * flat, so the whole folder can be listed and removed when they delete their account.
 */
export function boardPhotoPath(
  userId: string,
  classId: string,
  photoId: string,
): string {
  return `${userId}/${classId}-${photoId}.jpg`;
}
