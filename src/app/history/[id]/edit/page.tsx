'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import FreeTrainingForm from '@/components/FreeTrainingForm'
import { useSessions } from '@/hooks/useSessions'

export default function EditFreeTrainingPage() {
  const { id } = useParams<{ id: string }>()
  const { sessions, isLoading, error } = useSessions()
  const session = sessions.find((item) => item.id === id)
  if (isLoading) return <p role="status">Loading training…</p>
  if (!session || session.type !== 'free') return (
    <div className="flex flex-col gap-4">
      <p role="alert">{error ? 'Could not load your training. Please try again.' : 'Free training not found.'}</p>
      <Link href="/history" className="text-accent hover:underline">Back to training log</Link>
    </div>
  )
  return <FreeTrainingForm key={session.id} session={session} />
}
