/**
 * Little conversations between the crew (EUNGARAGE 2.0, crew lines).
 *
 * Each is two to four bubbles, in order, between two or more of them. The
 * dialogue director (src/systems/dialogue.ts) starts one when the first two
 * speakers are near each other and free to look up, everyone in it is in
 * the room, and the room is not busy with anything else; nobody walks over
 * for it — whoever is across the room chimes in from where they are.
 *
 * Same rules as src/data/crewLines.ts: Korean / English pairs, under 20
 * characters in Korean, each in its speaker's own voice. REVEN only ever
 * meows or does cat things. The studio's works are mentioned only as
 * src/data/projects.ts has them.
 */
import type { Line } from '@/data/crewLines'

export interface TalkLine extends Line {
  /** Who says it: an id from src/data/characters.ts. */
  readonly who: string
}

export interface CrewTalk {
  readonly id: string
  readonly lines: readonly TalkLine[]
}

const s = (who: string, ko: string, en: string): TalkLine => ({ who, ko, en })

export const CREW_TALKS: readonly CrewTalk[] = [
  { id: 'new-idea', lines: [
    s('momo', '얘들아, 나 또 좋은 생각 났어!', "Guys, I've got another great idea!"),
    s('nunu', '대표님, 아직 구현할 게 남았어요.', "Boss, we're still building stuff."),
    s('poko', '일단 들어는 보자.', "Let's at least hear it."),
    s('ruki', '실현 가능성부터 확인할게.', "I'll check if it's doable first."),
  ] },
  { id: 'small-feature', lines: [
    s('momo', '이번엔 진짜 작은 기능이야!', "This one's really small, I swear!"),
    s('yomi', '그럼 나는 음악부터 만들까?', 'Then should I start on the music?'),
    s('nunu', '작은 기능은 없어요, 대표님.', "Boss, nothing is ever small."),
    s('reven', '냐아. (동의)', 'Mew. (agreed)'),
  ] },
  { id: 'bug-found', lines: [
    s('nunu', '찾았다, 그 버그!', 'Found it—that bug!'),
    s('ruki', '재현 조건 적어 둘게.', "I'll write down the repro steps."),
    s('nunu', '이번엔 진짜 끝낸다.', "This time I'm finishing it."),
  ] },
  { id: 'broke-again', lines: [
    s('ruki', '누누, 이거 또 깨졌어.', 'Nunu, this broke again.'),
    s('nunu', '…몇 번째 화면이야?', '…which screen?'),
    s('ruki', '세 번째. 캡처도 있어.', 'The third. I have screenshots.'),
    s('nunu', '근거가 완벽하네.', 'Airtight evidence.'),
  ] },
  { id: 'cute-villain', lines: [
    s('poko', '악당을 귀엽게 만들까?', 'Should the villain be cute?'),
    s('momo', '귀여운 악당 최고야!', 'Cute villains are the best!'),
    s('ruki', '비슷한 사례 찾아볼게.', "I'll look for similar examples."),
  ] },
  { id: 'new-theme', lines: [
    s('yomi', '새 테마 들어 볼래?', 'Wanna hear the new theme?'),
    s('momo', '틀어 줘! 크게!', 'Play it! Loud!'),
    s('reven', '(리듬에 맞춰 꼬리 탁탁)', '(tail taps along to the beat)'),
    s('yomi', '레븐이 박자 탔다!', "Reven's got the beat!"),
  ] },
  { id: 'snack-time', lines: [
    s('momo', '간식 시간 아니야?', "Isn't it snack time?"),
    s('nunu', '빌드 끝나면요.', 'After the build finishes.'),
    s('reven', '(냉장고 앞으로 달려간다)', '(runs to the fridge)'),
    s('momo', '레븐은 벌써 갔어!', "Reven's already there!"),
  ] },
  { id: 'tight-schedule', lines: [
    s('ruki', '일정표 보니까 빠듯해.', 'The schedule looks tight.'),
    s('momo', '그럼 재미를 더 넣자!', "Then let's add more fun!"),
    s('nunu', '…그럼 일정이 더 늘어요.', '…that makes it longer.'),
  ] },
  { id: 'twist', lines: [
    s('poko', '반전 하나 생각났어.', 'I thought of a twist.'),
    s('ruki', '앞 장면이랑 안 맞으면?', 'What if it breaks an earlier scene?'),
    s('poko', '그것까지 복선이야.', "That's foreshadowing too."),
    s('ruki', '…확인해 볼게.', "…I'll verify that."),
  ] },
  { id: 'cat-keyboard', lines: [
    s('nunu', '레븐, 키보드에서 내려와.', 'Reven, off the keyboard.'),
    s('reven', '(못 들은 척 식빵)', "(loafs; didn't hear a thing)"),
    s('nunu', '방금 커밋 메시지 썼지?', 'Did you just write a commit message?'),
  ] },
  { id: 'rain', lines: [
    s('yomi', '비 온다. 빗소리 좋다.', "It's raining. Lovely sound."),
    s('poko', '비 오는 장면 쓰고 싶다.', 'I want to write a rain scene.'),
    s('yomi', '그럼 피아노로 깔게.', "Then I'll lay down piano."),
  ] },
  { id: 'naming', lines: [
    s('momo', '새 게임 이름 정하자!', "Let's name the new game!"),
    s('poko', '짧고 이상한 게 좋아.', 'Short and strange is good.'),
    s('ruki', '상표 검색부터 해야 돼.', 'Trademark search first.'),
    s('momo', '루키는 늘 현실적이야!', 'Ruki, always so practical!'),
  ] },
  { id: 'water-check', lines: [
    s('ruki', '다들 오늘 물 마셨어?', 'Has everyone had water today?'),
    s('nunu', '…커피도 물이지?', '…coffee counts, right?'),
    s('ruki', '아니, 데이터상 아니야.', 'No. Not according to the data.'),
  ] },
  { id: 'sleepy-nunu', lines: [
    s('momo', '누누, 졸려 보여!', 'Nunu, you look sleepy!'),
    s('nunu', '안 졸려요… 쿨…', 'Not sleepy… zzz…'),
    s('yomi', '자장가 틀어 줄까?', 'Should I play a lullaby?'),
    s('nunu', '그건 반칙이야.', "That's cheating."),
  ] },
  { id: 'double-map', lines: [
    s('momo', '맵을 두 배로 키우자!', "Let's double the map!"),
    s('ruki', '작업량도 두 배야.', 'Double the work too.'),
    s('nunu', '아니, 세 배요.', 'No—triple.'),
    s('reven', '(조용히 자리를 뜬다)', '(quietly leaves the room)'),
  ] },
  { id: 'silent-scene', lines: [
    s('poko', '상담 장면 대사, 들어 볼래?', 'Wanna hear the counseling scene?'),
    s('yomi', '여기선 음악을 빼자.', "Let's drop the music here."),
    s('poko', '침묵이라… 좋다.', 'Silence… nice.'),
  ] },
  { id: 'worm-up-music', lines: [
    s('momo', 'WORM UP! 음악, 언제 넣지?', 'When does WORM UP! get music?'),
    s('yomi', '이야기 다 듣고 만들래.', "After I've heard the whole story."),
    s('poko', '처음부터 끝까지 다 있어.', "It's all there, start to finish."),
    s('yomi', '그럼 천천히 다 들어 볼게.', "Then I'll take my time listening."),
  ] },
  { id: 'rubato-clues', lines: [
    s('ruki', 'RUBATO 단서 74개 다 봤어?', 'Seen all 74 RUBATO clues?'),
    s('poko', '하나하나 다 사연이 있지.', 'Every single one has a story.'),
    s('momo', '나는 아직 서른 개째야!', "I'm still on number thirty!"),
  ] },
  { id: 'lunai-mood', lines: [
    s('momo', 'LUNAI에 오늘 기분 적었어?', 'Logged your mood in LUNAI today?'),
    s('yomi', '응, 노래로 답이 왔어.', 'Yep, it answered with a song.'),
    s('poko', '나는 캐릭터랑 얘기했어.', 'I talked with the character.'),
  ] },
  { id: 'lumiora-legato', lines: [
    s('ruki', '레가토로 다리가 이어진대.', 'Legato joins bridges, apparently.'),
    s('yomi', '음악이 길이 되는 거지.', 'The music becomes the path.'),
    s('nunu', '그걸 코드로 짜는 건 나야…', "And I'm the one coding that…"),
  ] },
  { id: 'parcel-box', lines: [
    s('momo', '택배 왔다!', 'A package came!'),
    s('reven', '(상자 안으로 먼저 들어간다)', '(gets into the box first)'),
    s('ruki', '상자 주인이 정해졌네.', 'The box has an owner now.'),
  ] },
  { id: 'tidy-desks', lines: [
    s('ruki', '책상 정리 좀 할까?', 'Shall we tidy the desks?'),
    s('poko', '내 책상은 계획된 혼돈이야.', 'My desk is planned chaos.'),
    s('nunu', '내 건 그냥 혼돈.', "Mine's just chaos."),
  ] },
  { id: 'night-sky', lines: [
    s('momo', '다들 창밖 봐! 별 많아!', 'Look outside! So many stars!'),
    s('yomi', '별빛 BGM 깔아야지.', 'Cue the starlight BGM.'),
    s('poko', '이건 엔딩 장면이다.', 'This is an ending scene.'),
    s('reven', '(창틀에 폴짝)', '(hops onto the window sill)'),
  ] },
  { id: 'whose-pudding', lines: [
    s('yomi', '냉장고 푸딩 누구 거야?', 'Whose pudding is in the fridge?'),
    s('momo', '앗, 그거 내 거…였나?', "Oops, that's mine… maybe?"),
    s('ruki', '이름표 확인했어. 누누 거.', "Checked the label. Nunu's."),
    s('nunu', '아무도 건드리지 마.', 'Nobody touch it.'),
  ] },
  { id: 'playtest', lines: [
    s('nunu', '새 빌드 나왔어. 해 볼 사람?', "New build's up. Who'll test?"),
    s('momo', '나! 나 할래!', 'Me! Me!'),
    s('ruki', '나는 기록할게.', "I'll take notes."),
  ] },
  { id: 'sad-scene', lines: [
    s('poko', '이 장면, 너무 슬픈가?', 'Is this scene too sad?'),
    s('yomi', '음악으로 살짝 안아 줄게.', "I'll hold it gently with music."),
    s('momo', '슬퍼도 따뜻하면 돼.', "Sad is fine if it's warm."),
  ] },
  { id: 'one-more-ending', lines: [
    s('momo', '엔딩을 하나 더 넣으면…', 'If we add one more ending…'),
    s('nunu', '대표님.', 'Boss.'),
    s('momo', '…다음 버전에!', '…in the next version!'),
  ] },
  { id: 'cat-follows', lines: [
    s('reven', '냐앙~ (졸졸)', 'Mrrow~ (trailing along)'),
    s('yomi', '레븐, 나 따라오는 거야?', 'Reven, are you following me?'),
    s('reven', '(모르는 척 앉는다)', '(sits, all innocence)'),
  ] },
  { id: 'rabbit-hole', lines: [
    s('ruki', '자료 찾다가 세 시간 지났어.', 'Three hours down a research hole.'),
    s('poko', '재밌는 거 나왔어?', 'Find anything fun?'),
    s('ruki', '공룡은 박자를 탈까?', 'Do dinosaurs feel rhythm?'),
    s('yomi', '루키는 타잖아!', 'You do, Ruki!'),
  ] },
  { id: 'controller-feel', lines: [
    s('nunu', '이 컨트롤러 감도 어때?', "How's this controller feel?"),
    s('momo', '손에 착 붙어!', 'Fits right in the hand!'),
    s('nunu', '좋아, 그대로 간다.', 'Great, locking it in.'),
  ] },
  { id: 'five-minutes', lines: [
    s('momo', '오 분만 회의하자!', 'Five-minute meeting!'),
    s('ruki', '지난번 오 분은 한 시간이었어.', 'Last "five minutes" was an hour.'),
    s('poko', '그래도 좋은 이야기였지.', 'Still, it was a good story.'),
  ] },
  { id: 'radio-requests', lines: [
    s('yomi', '라디오 신청곡 받아요~', 'Taking radio requests~'),
    s('poko', '비 오는 밤 노래.', 'A rainy-night song.'),
    s('nunu', '안 졸린 노래.', 'Something that keeps me awake.'),
    s('yomi', '둘 다 해 볼게!', "I'll try both!"),
  ] },
  { id: 'all-bugs', lines: [
    s('nunu', '버그 다 잡았다… 오늘은.', 'All bugs caught… for today.'),
    s('momo', '누누 최고! 박수!', "Nunu's the best! Applause!"),
    s('reven', '(박수 대신 꼬리로 바닥 탁)', '(thumps tail instead of clapping)'),
  ] },
  { id: 'typo', lines: [
    s('ruki', '포코, 여기 오타 있어.', "Poko, there's a typo here."),
    s('poko', '그건 의도된… 아니, 고칠게.', "That's intentional… no, I'll fix it."),
  ] },
  { id: 'sticky-wall', lines: [
    s('momo', '포스트잇이 벽을 넘었어!', 'The sticky notes outgrew the wall!'),
    s('ruki', '분류해서 표로 만들게.', "I'll sort them into a table."),
    s('poko', '버려진 아이디어도 이야기야.', 'Dropped ideas are stories too.'),
  ] },
  { id: 'earworm', lines: [
    s('yomi', '♪ 흐흐음~ 음~', '♪ hmm-hmm~ hmm~'),
    s('nunu', '그 노래 머리에서 안 나가.', "That tune won't leave my head."),
    s('yomi', '성공이다!', 'Success!'),
  ] },
]
