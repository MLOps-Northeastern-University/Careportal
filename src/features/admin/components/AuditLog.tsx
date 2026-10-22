import { useState } from 'react';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { LoadingState } from '@/components/states/LoadingState';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { userFacingMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useAudit } from '../api/queries';
import {
  AUDIT_ACTION_LABELS,
  AUDIT_PAGE_SIZE,
  describeAction,
  type AuditAction,
} from '../model/admin';

const TYPING_DELAY_MS = 300;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Who viewed or changed what, newest first. Read-only. Filters by action, person and patient. */
export function AuditLog({ now }: { now: Date }) {
  const [action, setAction] = useState<AuditAction | ''>('');
  const [actor, setActor] = useState('');
  const [patientId, setPatientId] = useState('');
  const [offset, setOffset] = useState(0);
  const typedActor = useDebouncedValue(actor, TYPING_DELAY_MS);
  // Only a whole ID filters; a half-typed one would match nothing.
  const wholePatientId = UUID_PATTERN.test(patientId.trim()) ? patientId.trim() : undefined;

  const { data, error, isPending, isPlaceholderData, refetch } = useAudit({
    action: action || undefined,
    actor: typedActor || undefined,
    patientId: wholePatientId,
    offset,
  });

  const filter =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setOffset(0);
    };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel htmlFor="audit-action">Action</FieldLabel>
          <NativeSelect
            id="audit-action"
            className="w-full"
            value={action}
            onChange={(event) => filter(setAction)(event.target.value as AuditAction | '')}
          >
            <NativeSelectOption value="">Everything</NativeSelectOption>
            {Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="audit-actor">Who (email)</FieldLabel>
          <Input
            id="audit-actor"
            type="search"
            autoComplete="off"
            value={actor}
            onChange={(event) => filter(setActor)(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="audit-patient">Patient ID</FieldLabel>
          <Input
            id="audit-patient"
            type="search"
            autoComplete="off"
            className="font-mono"
            value={patientId}
            onChange={(event) => filter(setPatientId)(event.target.value)}
          />
        </Field>
      </div>

      {isPending ? (
        <LoadingState label="Loading the audit log…" />
      ) : !data ? (
        <ErrorState
          title="Couldn't load the audit log"
          message={userFacingMessage(error)}
          onRetry={() => void refetch()}
        />
      ) : data.entries.length === 0 ? (
        <EmptyState title="Nothing matches" description="Try another action, person or patient." />
      ) : (
        <>
          <div
            className={cn(
              'overflow-x-auto rounded-lg border transition-opacity',
              isPlaceholderData && 'opacity-60',
            )}
          >
            {/* On a phone each entry is stacked, so the action isn't cut off. */}
            <Table>
              <TableHeader className="max-sm:sr-only">
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>What</TableHead>
                  <TableHead>Patient</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.entries.map((entry) => (
                  <TableRow
                    key={entry.id}
                    className="max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-3 max-sm:gap-y-1 max-sm:p-3 max-sm:*:p-0"
                  >
                    <TableCell className="whitespace-nowrap max-sm:row-start-1 max-sm:text-xs max-sm:text-muted-foreground">
                      {formatDateTime(entry.at, now)}
                    </TableCell>
                    <TableCell className="max-sm:col-span-2 max-sm:whitespace-normal">
                      <span className="block">{entry.actorName}</span>
                      <span className="block text-xs text-muted-foreground">
                        {entry.actorEmail}
                      </span>
                    </TableCell>
                    <TableCell className="max-sm:col-span-2 max-sm:font-medium max-sm:whitespace-normal">
                      <span className="block">{describeAction(entry.action)}</span>
                      {entry.detail && (
                        <span className="block text-xs text-muted-foreground">{entry.detail}</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs max-sm:col-start-2 max-sm:row-start-1">
                      {entry.patientId ? (
                        <button
                          type="button"
                          className="rounded-sm underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                          title="Show only this patient"
                          onClick={() => filter(setPatientId)(entry.patientId ?? '')}
                        >
                          {/* The last block of the ID: enough to tell patients apart at a glance. */}
                          …{entry.patientId.slice(-12)}
                          <span className="sr-only"> (show only this patient)</span>
                        </button>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between gap-4 text-sm">
            <p className="text-muted-foreground">
              {offset + 1}–{offset + data.entries.length} of {data.total}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - AUDIT_PAGE_SIZE))}
              >
                Newer
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={offset + AUDIT_PAGE_SIZE >= data.total}
                onClick={() => setOffset(offset + AUDIT_PAGE_SIZE)}
              >
                Older
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
