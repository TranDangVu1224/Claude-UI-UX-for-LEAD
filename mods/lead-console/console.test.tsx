import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const PANE = {
  plugin: 'lead-console',
  component: 'Pane',
  requestId: 'lead-console',
  props: {
    title: 'Console',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

/** Stands for the engine beneath the mod, and records what it was asked. */
function world(on: On, files: Record<string, string> = {}) {
  const seen = { toasts: [] as string[], themes: 0, clears: 0, files }

  mock.store(on)
  mock.clock(on, { now: 1000 })
  on('command.register', () => ({ value: { command: 'console' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.toast', ($, e) => {
    seen.toasts.push(String(e.text))

    return { value: undefined }
  })
  on('theme.set', () => {
    seen.themes += 1

    return { value: { isDrawn: true, requestId: 'theme' } }
  })
  on('theme.clear', () => {
    seen.clears += 1

    return { value: { isDrawn: false, reason: 'cleared' } }
  })
  on('session.root', () => ({ value: '/repo' }))
  on('fs.exists', ($, e) => ({ value: e.path in seen.files }))
  on('fs.read', ($, e) => ({ value: seen.files[e.path] ?? '' }))
  on('fs.write', ($, e) => {
    seen.files[e.path] = e.text

    return { value: undefined }
  })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('turn.start', ($, e) => ({ turnId: e.turnId }))
  on('turn.complete', ($, e) => ({ text: e.answer }))
  on('tool.call', ($, e) =>
    e.tool === 'TaskCreate' ? { result: { task: { id: '1', subject: 'Viết test' } } } : { result: {} },
  )

  return seen
}

/** A `/console` line as the person types it. */
const typed = (args: string) => ({
  command: 'console',
  args,
  origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 120 },
}) as const

const START = { cwd: '/repo', surface: 'desktop', isInteractive: true } as const

test('tiến trình: công cụ, danh sách việc và toast khi xong', async ($, on) => {
  const seen = world(on)

  await $.session.start(START)
  await $.turn.start({ text: 'làm đi', turnId: 't1' })
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  await $.tool.call({ tool: 'TaskCreate', subject: 'Viết test', description: 'x' })
  await $.turn.complete({ answer: 'ok', durationMs: 65000, isAborted: false, turnId: 't1', reason: 'answer' })

  expect(seen.toasts).toContain('✓ Xong sau 1m 5s · 2 công cụ')

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /Bash npm test/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /○ Viết test/ })).toBeDefined()
    await ui.unmount()
  }
})

test('lệnh đổi theme, và mặc định thì gỡ theme', async ($, on) => {
  const seen = world(on)

  await $.session.start(START)
  expect(seen.themes).toBe(0)
  expect(seen.clears).toBe(0)

  for (const name of ['paper', 'night', 'contrast']) {
    await $.command.run(typed(`theme ${name}`))
  }

  await $.command.run(typed('accent #ff8800'))
  expect(seen.themes).toBe(4)

  await $.command.run(typed('accent off'))
  await $.command.run(typed('theme default'))
  expect(seen.clears).toBe(1)
})

test('ý tưởng: thêm, gắn sao lên đầu, ghi vào file có sẵn', async ($, on) => {
  const seen = world(on, { '/repo/.lead-console.json': '{}' })

  await $.session.start(START)
  await $.command.run(typed('idea Ý một'))
  await $.command.run(typed('idea Ý hai'))

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-ideas' })
  await ui.press({ key: 'star-2' })
  await ui.input({ key: 'new-idea-3', text: 'Ý ba' })

  const saved = JSON.parse(seen.files['/repo/.lead-console.json'] ?? '')
  expect(saved.ideas.length).toBe(3)
  expect(saved.ideas[1].starred).toBe(true)
  expect((await ui.find({ type: 'Text', text: /Ý/ }))?.text).toBe('★ Ý hai')
  await ui.unmount()
})

test('file JSON hỏng không bị ghi đè', async ($, on) => {
  const seen = world(on, { '/repo/.lead-console.json': '{ hỏng' })

  await $.session.start(START)
  await $.command.run(typed('idea mới'))

  expect(seen.files['/repo/.lead-console.json']).toBe('{ hỏng')
})
