import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { z } from 'zod';
import { validate, ValidationError } from '@/application/organization/errors';
import { BacklogTimezoneSchema } from '@/domain/backlog';
import {
  organizationDb,
  organizationResponse,
  readBody,
  readId,
  readQuery,
  requireNoQuery,
  type OrganizationRouteContext,
} from '@/app/api/organization/http';

const emptyBody = z.strictObject({});
export const sprintClockQuery = z.strictObject({
  tz: BacklogTimezoneSchema.optional(),
});

export function viewerTimezone(request: Request, queryTz?: string) {
  const header = request.headers.get('X-Azusa-Time-Zone');
  const headerTz =
    header === null ? undefined : validate(BacklogTimezoneSchema, header);
  if (queryTz && headerTz && queryTz !== headerTz)
    throw new ValidationError('Conflicting viewer timezones.');
  return queryTz ?? headerTz;
}

export function readSprintClock(request: Request) {
  return {
    tz: viewerTimezone(request, readQuery(request, sprintClockQuery).tz),
  };
}
type QueryOperation<T> = (db: PgliteDatabase, value: T) => Promise<unknown>;
type SprintClock = ReturnType<typeof readSprintClock>;
type ItemOperation = (
  db: PgliteDatabase,
  id: string,
  options?: SprintClock,
) => Promise<unknown>;
type ItemBodyOperation<T> = (
  db: PgliteDatabase,
  id: string,
  value: T,
  options?: SprintClock,
) => Promise<unknown>;
type ChildContext<K extends string> = {
  params: Promise<{ id: string } & Record<K, string>>;
};
type ChildOperation<T> = (
  db: PgliteDatabase,
  id: string,
  childId: string,
  value: T,
) => Promise<unknown>;

async function readOptionalBody<T>(
  request: Request,
  schema: z.ZodType<T>,
  optional: boolean,
  sprintClock = false,
) {
  // The server gives a DELETE without a body an empty stream, not null.
  if (!optional || (await request.clone().text()))
    return readBody(
      request,
      schema,
      sprintClock ? sprintClockQuery : undefined,
    );
  if (sprintClock) readQuery(request, sprintClockQuery);
  else requireNoQuery(request);
  return validate(schema, {});
}

export function queryHandler<T>(
  schema: z.ZodType<T>,
  operation: QueryOperation<T>,
) {
  return (request: Request) =>
    organizationResponse(async () => {
      const query = readQuery(request, schema);
      return operation(await organizationDb(), query);
    });
}

export function bodyHandler<T>(
  schema: z.ZodType<T>,
  operation: QueryOperation<T>,
  status = 200,
) {
  return (request: Request) =>
    organizationResponse(async () => {
      const body = await readBody(request, schema);
      return operation(await organizationDb(), body);
    }, status);
}

export function itemHandler(
  operation: ItemOperation,
  method: 'GET' | 'POST' | 'DELETE' = 'GET',
  sprintClock = false,
) {
  return (request: Request, context: OrganizationRouteContext) =>
    organizationResponse(async () => {
      const options = sprintClock ? readSprintClock(request) : undefined;
      if (method === 'POST')
        await readOptionalBody(request, emptyBody, true, sprintClock);
      else if (!sprintClock) requireNoQuery(request);
      const id = await readId(context);
      return operation(await organizationDb(), id, options);
    });
}

export function itemBodyHandler<T>(
  schema: z.ZodType<T>,
  operation: ItemBodyOperation<T>,
  { status = 200, optional = false, sprintClock = false } = {},
) {
  return (request: Request, context: OrganizationRouteContext) =>
    organizationResponse(async () => {
      const id = await readId(context);
      const options = sprintClock ? readSprintClock(request) : undefined;
      const body = await readOptionalBody(
        request,
        schema,
        optional,
        sprintClock,
      );
      return operation(await organizationDb(), id, body, options);
    }, status);
}

export function childHandler<K extends string, T>(
  key: K,
  schema: z.ZodType<T> | undefined,
  operation: ChildOperation<T | undefined>,
) {
  return (request: Request, context: ChildContext<K>) =>
    organizationResponse(async () => {
      const params = await context.params;
      const id = await readId({ params: Promise.resolve({ id: params.id }) });
      const childId = await readId({
        params: Promise.resolve({ id: params[key] }),
      });
      if (!schema) requireNoQuery(request);
      const body = schema ? await readBody(request, schema) : undefined;
      return operation(await organizationDb(), id, childId, body);
    });
}
