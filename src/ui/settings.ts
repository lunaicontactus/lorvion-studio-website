/**
 * SETTINGS page (EUNGARAGE 2.0): sound, motion, the shutter, graphics.
 * Every switch does something real (src/systems/settings.ts says what), and
 * says what it did. Language: Korean or English (src/systems/i18n.ts),
 * remembered in this browser. The sticker book and stamps can be cleared.
 */
import { motion } from '@/systems/motion'
import { sound } from '@/systems/sound'
import { readSettings, writeSettings, type Settings } from '@/systems/settings'
import { L, lang, setLang } from '@/systems/i18n'
import { stickers } from '@/systems/stickers'
import { audio } from '@/systems/audio'

const row = (name: keyof Settings | 'sound' | 'lang', title: string, note: string, options: readonly [string, string][], value: string): string => `
    <fieldset class="setting" data-setting="${name}">
      <legend>${title}</legend>
      <p class="setting__note">${note}</p>
      <div class="setting__opts">${options.map(([v, label]) => `
        <label><input type="radio" name="${name}" value="${v}"${v === value ? ' checked' : ''}><span>${label}</span></label>`).join('')}
      </div>
    </fieldset>`

// A volume knob: a slider 0–100 with its value said out loud (and 0 = off).
const knob = (name: 'music' | 'sfx', title: string, note: string, value: number): string => `
    <fieldset class="setting setting--knob" data-setting="${name}">
      <legend>${title}</legend>
      <p class="setting__note">${note}</p>
      <div class="setting__opts">
        <input type="range" name="${name}" min="0" max="100" step="5" value="${Math.round(value * 100)}" aria-label="${title}" data-knob="${name}">
        <output class="setting__val" data-knob-val="${name}">${Math.round(value * 100) === 0 ? L('꺼짐', 'Off') : `${Math.round(value * 100)}%`}</output>
      </div>
    </fieldset>`

export function mountSettings(): (() => void) | undefined {
  const host = document.querySelector<HTMLElement>('[data-settings]')
  if (!host) return undefined
  const s = readSettings()
  host.innerHTML = `
    <form class="settings" data-settings-form>
      ${row('lang', L('언어', 'Language'), L('메뉴, 버튼, 안내, 캐릭터와 게임 소개를 고른 언어로 보여 줘요.', 'Menus, buttons, notes, the crew and the games in the language you choose.'), [['ko', '한국어'], ['en', 'English']], lang)}
      ${row('sound', L('소리', 'Sound'), L('차고의 음악과 효과음. 처음에는 꺼져 있고, 켜야만 소리가 나요.', 'Music and sound effects. Off to begin with; nothing plays until you turn it on.'), [['on', L('켜기', 'On')], ['off', L('끄기', 'Off')]], sound.enabled ? 'on' : 'off')}
      ${knob('music', L('배경음악', 'Background music'), L('차고의 노래·라디오·밤 공기. 0 이면 꺼져요. 효과음과 따로예요.', 'The garage song, the radio and the night air. 0 turns it off; effects stay as they are.'), audio.levels.music)}
      ${knob('sfx', L('효과음', 'Sound effects'), L('셔터·문·크루·게임 소리. 0 이면 꺼져요. 배경음악과 따로예요.', 'The shutter, doors, crew and games. 0 turns them off; the music stays as it is.'), audio.levels.sfx)}
      ${row('motion', L('움직임', 'Motion'), L('움직임 줄이기를 고르면 캐릭터가 제자리에 서 있고, 화면 전환이 바로 바뀌어요. 기기 설정이 이미 줄이기라면 그대로 따라가요.', 'With reduced motion the crew stand still and screens change at once. If your device already asks for less motion, the site follows it.'), [['system', L('기기 설정 따르기', 'Follow my device')], ['reduce', L('움직임 줄이기', 'Reduce motion')]], s.motion)}
      ${row('intro', L('셔터 연출', 'Shutter intro'), L('차고에 들어갈 때 셔터가 올라가는 장면의 길이.', 'How long the shutter scene is when you come in.'), [['full', L('처음 방문처럼 전부', 'The whole scene')], ['short', L('짧게', 'Short')]], s.intro)}
      ${row('quality', L('그래픽 품질', 'Graphics'), L('낮추면 차고에 한 번에 나와 있는 크루가 다섯에서 셋으로 줄어 휴대폰이 덜 뜨거워요.', 'Lower shows three of the crew at once instead of five, so a phone runs cooler.'), [['high', L('보통', 'Normal')], ['low', L('가볍게', 'Light')]], s.quality)}
      <fieldset class="setting" data-setting="book">
        <legend>${L('스티커북 · 방문 도장', 'Sticker book · stamps')}</legend>
        <p class="setting__note">${L('이 브라우저에만 저장돼 있어요. 지우면 모은 스티커와 도장이 모두 사라지고 되돌릴 수 없어요.', 'Kept in this browser only. Clearing removes every sticker and stamp, and cannot be undone.')}</p>
        <div class="setting__opts"><button type="button" class="setting__danger" data-settings-reset>${L('스티커북과 도장 지우기', 'Clear stickers and stamps')}</button></div>
      </fieldset>
      <p class="settings__status" data-settings-status role="status"></p>
    </form>`
  const form = host.querySelector<HTMLFormElement>('[data-settings-form]')!
  const status = host.querySelector<HTMLElement>('[data-settings-status]')!
  const onKnob = (e: Event): void => {
    const input = e.target as HTMLInputElement
    const name = input.dataset['knob'] as 'music' | 'sfx' | undefined
    if (!name) return
    const v = Math.min(100, Math.max(0, Number(input.value))) / 100
    audio.setLevels({ ...audio.levels, [name]: v })
    const out = host.querySelector<HTMLOutputElement>(`[data-knob-val="${name}"]`)
    if (out) out.textContent = v === 0 ? L('꺼짐', 'Off') : `${Math.round(v * 100)}%`
  }
  const onChange = async (e: Event): Promise<void> => {
    const input = e.target as HTMLInputElement
    if (input.dataset['knob']) {
      const name = input.dataset['knob']
      const v = Number(input.value)
      status.textContent = name === 'music'
        ? (v === 0 ? L('배경음악을 껐어요. 효과음은 그대로예요.', 'Music off; effects unchanged.') : L(`배경음악 ${v}%`, `Music ${v}%`))
        : (v === 0 ? L('효과음을 껐어요. 배경음악은 그대로예요.', 'Effects off; music unchanged.') : L(`효과음 ${v}%`, `Effects ${v}%`))
      return
    }
    if (input.name === 'lang') {
      setLang(input.value === 'en' ? 'en' : 'ko')
      return
    }
    if (input.name === 'sound') {
      if ((input.value === 'on') !== sound.enabled) await sound.toggle()
      status.textContent = sound.enabled ? L('소리를 켰어요.', 'Sound is on.') : L('소리를 껐어요.', 'Sound is off.')
      return
    }
    writeSettings({ [input.name]: input.value } as Partial<Settings>)
    if (input.name === 'motion') {
      motion.changed()
      document.documentElement.dataset['motion'] = motion.reduced ? 'reduced' : 'full'
      status.textContent = motion.reduced ? L('움직임을 줄였어요.', 'Motion reduced.') : L('기기 설정을 따라요.', 'Following your device.')
    } else if (input.name === 'intro') status.textContent = input.value === 'short' ? L('다음부터 셔터가 짧게 올라가요.', 'Next time the shutter goes up quickly.') : L('다음부터 셔터 장면을 전부 보여 줘요.', 'Next time you get the whole shutter scene.')
    else status.textContent = input.value === 'low' ? L('다음에 차고에 들어가면 크루가 셋만 나와 있어요.', 'Next time, three of the crew are out.') : L('다음에 차고에 들어가면 크루가 다섯 나와 있어요.', 'Next time, five of the crew are out.')
  }
  const onReset = (e: MouseEvent): void => {
    if (!(e.target as HTMLElement).closest('[data-settings-reset]')) return
    if (!confirm(L('스티커와 도장을 모두 지울까요? 되돌릴 수 없어요.', 'Clear every sticker and stamp? This cannot be undone.'))) return
    stickers.reset()
    status.textContent = L('스티커북과 도장을 지웠어요.', 'Stickers and stamps cleared.')
  }
  form.addEventListener('input', onKnob)
  form.addEventListener('change', onChange)
  form.addEventListener('click', onReset)
  return () => { form.removeEventListener('input', onKnob); form.removeEventListener('change', onChange); form.removeEventListener('click', onReset) }
}
