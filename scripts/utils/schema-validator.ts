import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv, { type ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}



/**
 * Schema validator combining hand-written field checks (which emit clear,
 * domain-specific error messages) with strict JSON-Schema validation powered
 * by Ajv (against the schemas in `assets/schemas`).
 *
 * The manual checks run unconditionally; the Ajv checks run when the relevant
 * schema has been loaded via {@link loadSchema} or auto-loaded at construction.
 */
export class SchemaValidator {
  private schemas = new Map<string, unknown>();
  private validators = new Map<string, ValidateFunction>();
  private readonly ajv: Ajv;

  constructor(autoLoadDefaults = true) {
    this.ajv = new Ajv({ allErrors: true, strict: false });
    addFormats(this.ajv);
    if (autoLoadDefaults) {
      this.tryLoad('article-input', 'assets/schemas/article-input.json');
      this.tryLoad('analysis-result', 'assets/schemas/analysis-result.json');
    }
  }

  /** Load and compile a JSON schema by logical name. */
  loadSchema(name: string, schemaPath: string): void {
    const fullPath = resolve(__dirname, '..', '..', schemaPath);
    if (!existsSync(fullPath)) {
      throw new Error(`Schema file not found: ${fullPath}`);
    }
    const raw = readFileSync(fullPath, 'utf-8');
    const schema = JSON.parse(raw);
    this.schemas.set(name, schema);
    this.validators.set(name, this.ajv.compile(schema));
  }

  private tryLoad(name: string, schemaPath: string): void {
    try {
      this.loadSchema(name, schemaPath);
    } catch {
      // Schema file missing in this environment; manual validation still works.
    }
  }

  getSchema(name: string): unknown {
    const schema = this.schemas.get(name);
    if (!schema) {
      throw new Error(`Schema "${name}" not loaded. Call loadSchema first.`);
    }
    return schema;
  }

  /** Strict Ajv validation against a previously loaded schema. */
  validateWithSchema(name: string, data: unknown): ValidationResult {
    const validate = this.validators.get(name);
    if (!validate) {
      return { valid: true, errors: [] };
    }
    const ok = validate(data);
    if (ok) return { valid: true, errors: [] };
    const errors = (validate.errors ?? []).map((e) => `${name}: ${e.instancePath || "(root)"} ${e.message ?? "invalid"}`);
    return { valid: false, errors };
  }

  validateArticleInput(input: unknown): ValidationResult {
    const manual = this.validateArticleInputManual(input);
    const schema = this.validateWithSchema('article-input', input);
    const errors = [...manual.errors, ...schema.errors];
    return { valid: errors.length === 0, errors };
  }

  validateAnalysisResult(result: unknown): ValidationResult {
    const manual = this.validateAnalysisResultManual(result);
    const schema = this.validateWithSchema('analysis-result', result);
    const errors = [...manual.errors, ...schema.errors];
    return { valid: errors.length === 0, errors };
  }

  private validateArticleInputManual(input: unknown): ValidationResult {
    const errors: string[] = [];

    if (typeof input !== 'object' || input === null) {
      return { valid: false, errors: ['Input must be an object'] };
    }

    const obj = input as Record<string, unknown>;

    if (typeof obj.headline !== 'string' || obj.headline.length < 1) {
      errors.push('headline is required and must be a non-empty string');
    }

    if (obj.body !== undefined && typeof obj.body !== 'string') {
      errors.push('body must be a string if provided');
    }

    if (obj.url !== undefined) {
      if (typeof obj.url !== 'string') {
        errors.push('url must be a string if provided');
      } else {
        try {
          new URL(obj.url);
        } catch {
          errors.push('url must be a valid URI');
        }
      }
    }

    if (obj.sourceDomain !== undefined && typeof obj.sourceDomain !== 'string') {
      errors.push('sourceDomain must be a string if provided');
    }

    if (obj.author !== undefined && typeof obj.author !== 'string') {
      errors.push('author must be a string if provided');
    }

    if (obj.publishedDate !== undefined) {
      if (typeof obj.publishedDate !== 'string') {
        errors.push('publishedDate must be a string if provided');
      } else {
        const date = new Date(obj.publishedDate);
        if (Number.isNaN(date.getTime())) {
          errors.push('publishedDate must be a valid ISO 8601 date-time');
        }
      }
    }

    if (obj.category !== undefined) {
      const validCategories = [
        'politics', 'entertainment', 'health', 'science', 'technology',
        'business', 'sports', 'world', 'local', 'opinion', 'other',
      ];
      if (typeof obj.category !== 'string' || !validCategories.includes(obj.category)) {
        errors.push(`category must be one of: ${validCategories.join(', ')}`);
      }
    }

    if (obj.language !== undefined && typeof obj.language !== 'string') {
      errors.push('language must be a string if provided');
    }

    if (obj.metadata !== undefined && (typeof obj.metadata !== 'object' || obj.metadata === null)) {
      errors.push('metadata must be an object if provided');
    }

    return { valid: errors.length === 0, errors };
  }

  private validateAnalysisResultManual(result: unknown): ValidationResult {
    const errors: string[] = [];

    if (typeof result !== 'object' || result === null) {
      return { valid: false, errors: ['Result must be an object'] };
    }

    const obj = result as Record<string, unknown>;

    const requiredFields = ['article', 'overallScore', 'riskLevel', 'classification', 'timestamp', 'agents'];
    for (const field of requiredFields) {
      if (!(field in obj)) {
        errors.push(`Missing required field: ${field}`);
      }
    }

    if (typeof obj.overallScore !== 'number' || obj.overallScore < 0 || obj.overallScore > 1) {
      errors.push('overallScore must be a number between 0 and 1');
    }

    const validRiskLevels = ['safe', 'suspicious', 'likely_clickbait', 'likely_fake_news', 'dangerous'];
    if (typeof obj.riskLevel !== 'string' || !validRiskLevels.includes(obj.riskLevel)) {
      errors.push(`riskLevel must be one of: ${validRiskLevels.join(', ')}`);
    }

    const validClassifications = ['legitimate', 'clickbait', 'fake_news', 'clickbait_and_fake_news', 'uncertain'];
    if (typeof obj.classification !== 'string' || !validClassifications.includes(obj.classification)) {
      errors.push(`classification must be one of: ${validClassifications.join(', ')}`);
    }

    if (typeof obj.timestamp !== 'string') {
      errors.push('timestamp must be a string');
    }

    if (!Array.isArray(obj.agents)) {
      errors.push('agents must be an array');
    } else {
      obj.agents.forEach((agent: unknown, i: number) => {
        if (typeof agent !== 'object' || agent === null) {
          errors.push(`agents[${i}] must be an object`);
          return;
        }
        const a = agent as Record<string, unknown>;
        if (typeof a.name !== 'string') errors.push(`agents[${i}].name must be a string`);
        if (typeof a.score !== 'number' || a.score < 0 || a.score > 1) errors.push(`agents[${i}].score must be 0-1`);
        if (typeof a.confidence !== 'number' || a.confidence < 0 || a.confidence > 1) errors.push(`agents[${i}].confidence must be 0-1`);
        if (!Array.isArray(a.findings)) errors.push(`agents[${i}].findings must be an array`);
      });
    }

    return { valid: errors.length === 0, errors };
  }
}

let defaultValidator: SchemaValidator | null = null;

export function getValidator(): SchemaValidator {
  if (!defaultValidator) {
    defaultValidator = new SchemaValidator();
  }
  return defaultValidator;
}
