// What the body map says about each muscle group. When a later version
// measures more of them, this list is the one place to change.

export type RegionId =
  | 'shoulders'
  | 'waist'
  | 'chest'
  | 'abs'
  | 'arms'
  | 'quads'
  | 'back'
  | 'rearShoulders'
  | 'hamstrings'
  | 'calves'

export interface Region {
  id: RegionId
  /** The side of the body it's seen from; choosing it turns the figure that way. */
  view: 'front' | 'back'
  label: string
  measured: boolean
  /** What LiftLens does with this part, shown when it's chosen. */
  detail: string
}

const NOT_MEASURED = 'Not measured in V1. LiftLens V1 measures only your shoulders and waist.'
const BACK_NOT_MEASURED = "Not measured. LiftLens V1 takes a front photo only, so it can't see your back."

function unmeasured(id: RegionId, label: string, view: 'front' | 'back'): Region {
  return { id, view, label, measured: false, detail: view === 'back' ? BACK_NOT_MEASURED : NOT_MEASURED }
}

export const REGIONS: Region[] = [
  {
    id: 'shoulders',
    view: 'front',
    label: 'Shoulders',
    measured: true,
    detail: 'Measured edge to edge across the outside of your shoulders. It is the top half of your ratio.',
  },
  {
    id: 'waist',
    view: 'front',
    label: 'Waist',
    measured: true,
    detail: 'Measured edge to edge, 65% of the way down from your shoulders to your hips. It is the bottom half of your ratio.',
  },
  unmeasured('chest', 'Chest', 'front'),
  unmeasured('abs', 'Abs', 'front'),
  unmeasured('arms', 'Arms', 'front'),
  unmeasured('quads', 'Quads', 'front'),
  unmeasured('back', 'Back muscles', 'back'),
  unmeasured('rearShoulders', 'Rear shoulders', 'back'),
  unmeasured('hamstrings', 'Hamstrings', 'back'),
  unmeasured('calves', 'Calves', 'back'),
]

export function region(id: RegionId): Region {
  return REGIONS.find((r) => r.id === id)!
}
