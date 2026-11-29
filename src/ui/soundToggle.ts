/**
 * The sound switch.
 *
 * Turning sound on is the gesture that unlocks audio, so the toggle is the only
 * place a context is ever created.
 */
import { sound } from '@/systems/sound'
import { L } from '@/systems/i18n'

export function mountSoundToggle(root: ParentNode = document): () => void {
  const btn = root.querySelector<HTMLButtonElement>('[data-sound-toggle]')
  if (!btn) return () => undefined

  const paint = (on: boolean): void => {
    btn.setAttribute('aria-pressed', String(on))
    btn.dataset['state'] = on ? 'on' : 'off'
    btn.setAttribute('aria-label', on ? L('소리 끄기', 'Turn sound off') : L('소리 켜기', 'Turn sound on'))
  }
  paint(sound.enabled)

  const onClick = (): void => {
    void sound.toggle().then(() => paint(sound.enabled))
  }
  btn.addEventListener('click', onClick)
  const offSub = sound.subscribe(paint)

  return () => {
    btn.removeEventListener('click', onClick)
    offSub()
  }
}
