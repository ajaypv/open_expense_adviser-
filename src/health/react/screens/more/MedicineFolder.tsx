import { ProjectFolder } from '@/components/motion/project-folder'
import { FolderCard } from '../../../../ui/FolderCard'
import { activeMedications, nextDose } from '../../../data/records'
import { HealthIcon } from '../../../ui/HealthIcon'

const clockOf = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const timeOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return clockOf(new Date(2000, 0, 1, h || 0, m || 0).getTime())
}

/** The medicines and supplements being taken, as a folder: each is a card with its dose and times, and the front says when the next dose is. Nothing when there are none. */
export function MedicineFolder({ now }: { now: number }) {
  const meds = activeMedications()
  if (meds.length === 0) return null
  const next = nextDose(now)
  const when = next ? `${new Date(next.at).toDateString() === new Date(now).toDateString() ? '' : 'tomorrow '}${clockOf(next.at)}` : ''
  return (
    <div className="mb-3 flex justify-center">
      <ProjectFolder
        title="Your medicines"
        description={next ? `Next ${when}` : 'No dose due'}
        itemLabel="medicine"
        ariaLabel={`Your medicines: ${meds.length}. ${next ? `Next dose ${when}.` : ''} Open to see them.`}
        previews={meds.map((m) => ({
          id: m.id,
          content: <FolderCard icon={<HealthIcon name="shield" size={20} />} hue="var(--h-heart, #d83b4f)" title={m.name} sub={m.dose || (m.kind === 'supplement' ? 'Supplement' : 'Medicine')} tail={m.times.length ? m.times.map(timeOf).join(', ') : 'No reminder'} />,
        }))}
      />
    </div>
  )
}
