import fs from 'fs';
import path from 'path';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  size?: number;          // bytes
  modelName?: string;
}

export class ModelValidator {
  /**
   * Basic GGUF validation – check existence, extension, and minimum size
   */
  validate(modelPath: string): ValidationResult {
    const errors: string[] = [];

    if (!modelPath) {
      errors.push('Model path is required');
      return { valid: false, errors };
    }

    if (!modelPath.toLowerCase().endsWith('.gguf')) {
      errors.push('File must have .gguf extension');
    }

    if (!fs.existsSync(modelPath)) {
      errors.push(`File does not exist: ${modelPath}`);
    }

    let size = 0;
    if (errors.length === 0) {
      try {
        const stat = fs.statSync(modelPath);
        size = stat.size;
        
        // 100 MB minimum as a sanity check (even tiny models are usually > 100MB)
        if (size < 100 * 1024 * 1024) {   
          errors.push('GGUF file is suspiciously small (< 100 MB). It might be corrupted or incomplete.');
        }
      } catch (e: any) {
        errors.push(`Could not read file metadata: ${e.message}`);
      }
    }

    const modelName = errors.length === 0
      ? path.basename(modelPath, '.gguf')
      : undefined;

    return {
      valid: errors.length === 0,
      errors,
      size: size || undefined,
      modelName
    };
  }
}
