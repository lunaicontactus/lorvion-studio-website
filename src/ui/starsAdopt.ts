/**
 * STARS: "응원의 별 달기" — the look of a supporter star, chosen and seen,
 * and an honest "not open yet".
 *
 * This is the shop window only. It imports nothing that talks to a server
 * or a payment provider, stores nothing and sends nothing: the name typed
 * in the preview stays on this screen. Support opens when its policy and
 * payment provider are approved (docs/EUNGARAGE_2_0.md); until then the
 * button explains, and that is all it does.
 */
import { esc } from '@/render/pages'
import { L } from '@/systems/i18n'
import { COLOURS, GRADES, SHAPES, stickerSvg, colourHex, type ShapeId } from '@/ui/starsStyles'
import { NAME_MAX } from '@/ui/starsData'
import type { SkyStar } from '@/systems/backend'
import { audio } from '@/systems/audio'

interface Pick {
  shape: ShapeId
  color: SkyStar['color']
  grade: SkyStar['grade']
  name: string
}

export function mountAdopt(host: HTMLElement): () => void {
  const pick: Pick = { shape: 'round', color: 'pink', grade: 2, name: '' }
  host.innerHTML = `
    <h2 id="sky-adopt-h" class="sky-chip sky-chip--pink">${L('응원의 별 달기', 'Light a supporter star')} <span class="sky-badge">${L('준비 중', 'Not open yet')}</span></h2>
    <p class="sky-adopt__lead">${L('언젠가 EUNGARAGE를 응원하는 마음을 별로 달 수 있게 될 거예요. 어떤 별이 될지 미리 골라 볼 수 있어요. 고른 내용은 이 화면에서만 보이고 어디에도 보내지 않아요.', 'One day you will be able to hang a star here to support EUNGARAGE. You can try the look now: what you pick stays on this screen and is not sent anywhere.')}</p>
    <div class="sky-adopt__grid">
      <div class="sky-adopt__preview" aria-hidden="true">
        <div class="sky-adopt__sky"><span class="sky-adopt__star" data-adopt-star></span></div>
        <p class="sky-adopt__name" data-adopt-name></p>
      </div>
      <div class="sky-adopt__opts">
        <fieldset><legend>${L('모양', 'Shape')}</legend><div class="sky-adopt__row">
          ${SHAPES.map((s) => `<label class="sky-opt"><input type="radio" name="adopt-shape" value="${s.id}"${s.id === pick.shape ? ' checked' : ''}>${stickerSvg(s.id, '#ffd6e8', 22)}<span>${L(s.ko, s.en)}${s.server ? '' : ` <small>${L('준비 중', 'later')}</small>`}</span></label>`).join('')}
        </div></fieldset>
        <fieldset><legend>${L('색', 'Colour')}</legend><div class="sky-adopt__row">
          ${COLOURS.map((c) => `<label class="sky-opt sky-opt--swatch"><input type="radio" name="adopt-color" value="${c.id}"${c.id === pick.color ? ' checked' : ''}><span class="sky-swatch" style="--c:${c.hex}"></span><span>${L(c.ko, c.en)}</span></label>`).join('')}
        </div></fieldset>
        <fieldset><legend>${L('크기', 'Size')}</legend><div class="sky-adopt__row">
          ${GRADES.map((g) => `<label class="sky-opt"><input type="radio" name="adopt-grade" value="${g.id}"${g.id === pick.grade ? ' checked' : ''}><span>${L(g.ko, g.en)}</span></label>`).join('')}
        </div></fieldset>
        <label class="sky-adopt__field">${L('별 이름 (미리 보기만)', 'Star name (preview only)')}
          <input type="text" data-adopt-input maxlength="${NAME_MAX}" autocomplete="off" placeholder="${L('예: 차고의 첫 별', 'e.g. First star over the garage')}">
        </label>
        <button type="button" class="sky-adopt__go" data-adopt-go aria-haspopup="dialog">${L('응원의 별 달기', 'Light a supporter star')}</button>
        <p class="sky-adopt__small">${L('지금은 결제도, 판매도 하지 않아요.', 'Nothing is for sale and no payment is taken.')}</p>
      </div>
    </div>
    <dialog class="sky-dialog" data-adopt-dialog aria-labelledby="sky-adopt-dh">
      <h3 id="sky-adopt-dh">${L('아직 열리지 않았어요', 'Not open yet')}</h3>
      <ul>
        <li>${L('응원의 별은 운영 정책과 결제 방법이 정해진 뒤에 열려요. 지금은 결제가 연결되어 있지 않아요.', 'Supporter stars open once the policy and payment method are settled. No payment is connected today.')}</li>
        <li>${L('아무것도 보내지 않았고, 아무것도 결제되지 않았어요. 고른 모양과 이름은 이 화면을 닫으면 사라져요.', 'Nothing was sent and nothing was charged. What you picked is gone when you leave this screen.')}</li>
        <li>${L('열리면 개발일지와 이 페이지에서 먼저 알려 드릴게요.', 'When it opens, the dev diary and this page will say so first.')}</li>
        <li>${L('여기의 별은 EUNGARAGE 안의 가상 기념 별이에요. 실제 천체가 아니에요.', 'These are virtual keepsake stars inside EUNGARAGE, not real celestial objects.')}</li>
      </ul>
      <form method="dialog"><button type="submit" class="sky-btn sky-btn--pink" data-adopt-close>${L('알겠어요', 'Got it')}</button></form>
    </dialog>`

  const star = host.querySelector<HTMLElement>('[data-adopt-star]')!
  const nameEl = host.querySelector<HTMLElement>('[data-adopt-name]')!
  const input = host.querySelector<HTMLInputElement>('[data-adopt-input]')!
  const dialog = host.querySelector<HTMLDialogElement>('[data-adopt-dialog]')!
  const paint = (): void => {
    const size = pick.grade === 3 ? 78 : pick.grade === 2 ? 62 : 48
    star.innerHTML = stickerSvg(pick.shape, colourHex(pick.color), size)
    star.style.setProperty('--c', colourHex(pick.color))
    nameEl.innerHTML = pick.name ? `★ ${esc(pick.name)}` : `<span>${L('이름을 적으면 여기에 보여요', 'Your star’s name shows here')}</span>`
    host.dataset['pick'] = `${pick.shape},${pick.color},${pick.grade}`
  }
  const onChange = (e: Event): void => {
    const t = e.target as HTMLInputElement
    if (t.name === 'adopt-shape') pick.shape = t.value as ShapeId
    else if (t.name === 'adopt-color') pick.color = t.value as SkyStar['color']
    else if (t.name === 'adopt-grade') pick.grade = Number(t.value) as SkyStar['grade']
    else if (t === input) pick.name = input.value.trim().slice(0, NAME_MAX)
    // A new look for the preview star twinkles once (radios fire input and change: only change).
    if (e.type === 'change' && t.type === 'radio') audio.play('star_twinkle', 0.35)
    paint()
  }
  const onClick = (e: MouseEvent): void => {
    if ((e.target as HTMLElement).closest('[data-adopt-go]')) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    }
  }
  host.addEventListener('change', onChange)
  host.addEventListener('input', onChange)
  host.addEventListener('click', onClick)
  paint()
  return () => {
    host.removeEventListener('change', onChange)
    host.removeEventListener('input', onChange)
    host.removeEventListener('click', onClick)
    if (dialog.open) dialog.close()
  }
}
