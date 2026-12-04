'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Button, EmptyState } from '@/components/ui'
import { usePublications, type PublicationKind } from '@/hooks/usePublications'

interface Props {
  kind: PublicationKind
  search?: string
  /** Called after a copy is created, with the new private routine id. */
  onSaved?: (copyId: string) => void
}

const NOUN: Record<PublicationKind, { plural: string; singular: string }> = {
  workout: { plural: 'workouts', singular: 'workout' },
  sequence: { plural: 'sequences', singular: 'sequence' },
}

export default function CommunityLibrary({ kind, search = '', onSaved }: Props) {
  const { publications, isLoading, error, fetchPublications, copyToLibrary } = usePublications()
  const [copies, setCopies] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)
  const [saveFailed, setSaveFailed] = useState<string | null>(null)

  useEffect(() => {
    void fetchPublications(kind, 'community')
  }, [fetchPublications, kind])

  const query = search.trim().toLowerCase()
  const filtered = publications.filter(
    (publication) => !query || publication.title.toLowerCase().includes(query),
  )
  const { plural, singular } = NOUN[kind]

  async function save(publicationId: string) {
    if (saving) return
    setSaving(publicationId)
    setSaveFailed(null)
    const copyId = await copyToLibrary(publicationId)
    if (copyId) {
      setCopies((prev) => ({ ...prev, [publicationId]: copyId }))
      onSaved?.(copyId)
    } else {
      setSaveFailed('Could not save this routine. Please try again.')
    }
    setSaving(null)
  }

  if (isLoading && publications.length === 0) {
    return <p role="status" className="text-muted">Loading community {plural}…</p>
  }

  if (error) {
    return (
      <p role="alert" className="rounded-control bg-danger/10 p-3 text-sm text-fg-2">
        Could not load community {plural}. Please try again.
      </p>
    )
  }

  if (publications.length === 0) {
    return (
      <div className="rounded-card border border-border-soft bg-surface p-6">
        <EmptyState
          title={`No community ${plural} yet`}
          body={`Shared ${plural} will show up here. Sharing is always your choice, and it never publishes your logs or statistics.`}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {saveFailed && (
        <p role="alert" className="rounded-control bg-danger/10 p-3 text-sm text-fg-2">{saveFailed}</p>
      )}
      {filtered.length === 0 ? (
        <EmptyState title={`No community ${plural} match`} body="Try another name or clear your search." />
      ) : (
        <ul className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((publication) => {
            const copyId = copies[publication.id]
            return (
              <li key={publication.id} className="min-w-0">
                <article className="glass-card flex min-w-0 flex-col gap-3 rounded-card p-4">
                  <h3 className="text-lg font-semibold break-words">{publication.title}</h3>
                  <p className="text-sm text-muted">
                    {publication.authorName ? `By ${publication.authorName}` : 'Shared by another member'}
                    {publication.description ? ` · ${publication.description}` : ''}
                  </p>
                  <p className="text-xs text-muted">Version {publication.version}</p>
                  {copyId ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        href={`/${plural}/${copyId}/play`}
                        className="inline-flex min-h-9 items-center rounded-control bg-accent px-4 text-sm font-semibold text-accent-on hover:bg-accent-hover"
                      >
                        Start your copy
                      </Link>
                      <Link href={`/${plural}`} className="text-sm text-accent hover:underline">
                        In your library
                      </Link>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => void save(publication.id)}
                      disabled={saving === publication.id}
                    >
                      {saving === publication.id ? 'Saving…' : `Save to my ${plural}`}
                    </Button>
                  )}
                </article>
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-sm text-muted">
        Saving copies a {singular} into your own library so you can edit and run it. Your logs stay private.
      </p>
    </div>
  )
}
