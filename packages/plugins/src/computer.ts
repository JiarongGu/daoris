// Other programs on this computer that a companion looks at and works, by Orca's own means for that.
import { both, type Event, type Plugin } from './index.ts'

const words = both({
  'zh-CN': {
    name: '点别的软件', does: '伙伴能看着并操作这台电脑上的一个软件：点按钮、填字、读上面写着什么。用在没有别的办法的小事上。', wants: '什么都不用准备，打开就能用。要动的那个软件得开着，或者让它去打开。', ready: '能用了',
    how: '跟伙伴说清楚是哪个软件、做什么，例如“把记事本里这几行存成明天的清单”。它在后面点，不抢你的鼠标和键盘；非得把那个软件放到前面不可时，它先问你。', sees: '它在动哪个软件，对话里会写着，旁边就能叫它停。它看得到那个软件窗口里的一切，所以别让它碰有私密内容的。',
    ends: '伙伴不能再看、再点别的软件，正在做的会停下来，它截的图都删掉。它做好的东西都还在。'
  },
  en: {
    name: 'Other programs', does: 'Companions can look at one program on this computer and work it: press buttons, fill things in, read what is there. For small things that cannot be done another way.', wants: 'Nothing. It works once it is open. The program has to be running, or have them start it.', ready: 'Ready',
    how: 'Say which program it is and what to do there, such as “Save these lines in Notepad as tomorrow\'s list”. They work in the background and leave you your mouse and keyboard. Where a program has to come to the front for it, they ask you first.', sees: 'The conversation says which program they are at, and you can stop them right there. They see all there is in that program\'s window, so keep them away from one with something private in it.',
    ends: 'Companions can look at and work no other program any more, what is under way there stops, and the pictures they took are deleted. What they have made is still there.'
  }
})
/** For so long after the last thing done there somebody is said to be at it still. In between they think. */
const AT_IT = 20_000

export const TELLS = `**Other programs on this computer.** You can look at and work a program that is open here, where nothing else gets it done: first see whether a file, a command or a page of the web would do. \`orca computer list-apps --json\` says what is running, \`orca computer launch-app <app> --json\` starts one in the background, \`orca computer get-app-state --app <app> --json\` gives what is in its window with an index for each thing, and \`orca computer click --app <app> --element-index <n> --json\` or \`orca computer set-value --app <app> --element-index <n> --value '<text>' --json\` does something there and gives what it looks like now. Read \`orca skills get computer-use\` before the first time: it says what works without taking the person's screen, which you never do unasked. Look only at what the person named, and say what you did there and what you could not see for certain.`

export const computer: Plugin = {
  manifest: { id: 'computer', name: words((say) => say.name), does: words((say) => say.does), wants: words((say) => say.wants), icon: 'monitor', wakes: ['computer'], tells: TELLS },
  start(host) {
    /** What somebody is at, by the conversation it comes out of. */
    const at = new Map<string, { on: string; over: ReturnType<typeof setTimeout> }>()
    const show = () => host.show({
      short: words((say) => say.ready), rows: [], ends: words((say) => say.ends), at: [...at].map(([session, { on }]) => ({ session, text: `“${on}”` })),
      below: [{ is: 'text', text: words((say) => say.how) }, { is: 'text', text: words((say) => say.sees), tone: 'quiet' }]
    })
    show()
    return (event: Event) => {
      if (event.is === 'used' && event.session !== undefined) {
        const { on, session } = event, was = at.get(session)
        clearTimeout(was?.over)
        at.set(session, { on, over: setTimeout(() => { at.delete(session); show() }, AT_IT) })
        if (was?.on !== on) show()
      }
      if (event.is === 'ends') for (const { over } of at.values()) clearTimeout(over)
    }
  }
}
