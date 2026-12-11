// Extension boundary only. No camera upload or recognition provider is implemented.
import type { Ingredient } from './model';
export interface FoodPhotoCandidate {
  ingredient: Ingredient;
  confidence: number;
  requiresConfirmation: true;
}
export interface FoodPhotoProvider {
  recognize(image: Blob, signal: AbortSignal): Promise<FoodPhotoCandidate[]>;
}
export const foodPhotoRecognitionAvailable = false;
