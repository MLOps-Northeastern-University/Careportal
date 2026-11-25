import { HttpResponse } from 'msw/http';
import type { BackendSchemas } from '@/api/schemas';

/*
 * Small checks that reproduce the Backend's pydantic validation, so the fake API
 * rejects the same input with the same 422 body. Only what the endpoints need.
 */

export type ValidationIssue = Pick<BackendSchemas['ValidationError'], 'loc' | 'msg' | 'type'>;

/** FastAPI's 422 response for invalid input. */
export function validationFailed(issues: ValidationIssue[]) {
  const body: BackendSchemas['HTTPValidationError'] = { detail: issues };
  return HttpResponse.json(body, { status: 422 });
}

/** Collects issues for one request body, with the same wording pydantic uses. */
export class IssueList {
  readonly issues: ValidationIssue[] = [];

  private add(loc: (string | number)[], msg: string, type: string) {
    this.issues.push({ loc: ['body', ...loc], msg, type });
  }

  string(
    value: unknown,
    loc: (string | number)[],
    { min, max, pattern }: { min: number; max: number; pattern?: RegExp },
  ): value is string {
    if (typeof value !== 'string') {
      this.add(
        loc,
        value === undefined ? 'Field required' : 'Input should be a valid string',
        value === undefined ? 'missing' : 'string_type',
      );
      return false;
    }
    if (value.length < min) {
      this.add(
        loc,
        `String should have at least ${min} character${min === 1 ? '' : 's'}`,
        'string_too_short',
      );
      return false;
    }
    if (value.length > max) {
      this.add(loc, `String should have at most ${max} characters`, 'string_too_long');
      return false;
    }
    if (pattern && !pattern.test(value)) {
      this.add(loc, `String should match pattern '${pattern.source}'`, 'string_pattern_mismatch');
      return false;
    }
    return true;
  }

  integer(
    value: unknown,
    loc: (string | number)[],
    { min, max }: { min: number; max: number },
  ): value is number {
    if (value === undefined) {
      this.add(loc, 'Field required', 'missing');
      return false;
    }
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      this.add(loc, 'Input should be a valid integer', 'int_type');
      return false;
    }
    if (value < min) {
      this.add(loc, `Input should be greater than or equal to ${min}`, 'greater_than_equal');
      return false;
    }
    if (value > max) {
      this.add(loc, `Input should be less than or equal to ${max}`, 'less_than_equal');
      return false;
    }
    return true;
  }

  number(
    value: unknown,
    loc: (string | number)[],
    { min, max }: { min: number; max: number },
  ): value is number {
    if (value === undefined) {
      this.add(loc, 'Field required', 'missing');
      return false;
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      this.add(loc, 'Input should be a valid number', 'float_type');
      return false;
    }
    if (value < min) {
      this.add(loc, `Input should be greater than or equal to ${min}`, 'greater_than_equal');
      return false;
    }
    if (value > max) {
      this.add(loc, `Input should be less than or equal to ${max}`, 'less_than_equal');
      return false;
    }
    return true;
  }

  oneOf<T extends string>(
    value: unknown,
    loc: (string | number)[],
    options: readonly T[],
  ): value is T {
    if (typeof value === 'string' && (options as readonly string[]).includes(value)) return true;
    const quoted = options.map((option) => `'${option}'`);
    const list = `${quoted.slice(0, -1).join(', ')} or ${quoted.at(-1)}`;
    this.add(
      loc,
      value === undefined ? 'Field required' : `Input should be ${list}`,
      value === undefined ? 'missing' : 'literal_error',
    );
    return false;
  }

  list(
    value: unknown,
    loc: (string | number)[],
    { min, max }: { min: number; max: number },
  ): value is unknown[] {
    if (!Array.isArray(value)) {
      this.add(
        loc,
        value === undefined ? 'Field required' : 'Input should be a valid list',
        value === undefined ? 'missing' : 'list_type',
      );
      return false;
    }
    if (value.length < min) {
      this.add(
        loc,
        `List should have at least ${min} item${min === 1 ? '' : 's'} after validation, not ${value.length}`,
        'too_short',
      );
      return false;
    }
    if (value.length > max) {
      this.add(
        loc,
        `List should have at most ${max} items after validation, not ${value.length}`,
        'too_long',
      );
      return false;
    }
    return true;
  }

  boolean(value: unknown, loc: (string | number)[]): value is boolean {
    if (typeof value === 'boolean') return true;
    this.add(
      loc,
      value === undefined ? 'Field required' : 'Input should be a valid boolean',
      value === undefined ? 'missing' : 'bool_type',
    );
    return false;
  }

  /** A model with extra="forbid": every field it doesn't know is an issue. */
  onlyKnown(body: Record<string, unknown>, known: readonly string[]): boolean {
    const extra = Object.keys(body).filter((key) => !known.includes(key));
    extra.forEach((key) => this.add([key], 'Extra inputs are not permitted', 'extra_forbidden'));
    return extra.length === 0;
  }

  object(value: unknown, loc: (string | number)[]): value is Record<string, unknown> {
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) return true;
    this.add(loc, 'Input should be a valid dictionary or object', 'model_type');
    return false;
  }
}

/** The request's JSON body, or undefined if it isn't valid JSON. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** FastAPI's response for a path id that isn't a UUID, or undefined when it is one. */
export function invalidUuid(value: string, name: string) {
  if (UUID_PATTERN.test(value)) return undefined;
  return HttpResponse.json(
    {
      detail: [
        {
          type: 'uuid_parsing',
          loc: ['path', name],
          msg: 'Input should be a valid UUID',
        },
      ],
    },
    { status: 422 },
  );
}
