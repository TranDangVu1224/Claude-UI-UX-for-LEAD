import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Call, Config, Idea, Priority, Tab, Task, ThemeName, Turn } from '../types'
import { buildLook, THEME_NAMES } from './themes'

const PANE = 'lead-console'
const TITLE = 'Console'
const DATA_FILE = '.lead-console.json'
const KEPT_CALLS = 100

const DEFAULT_CONFIG: Config = {
  theme: 'default',
  accent: null,
  band: true,
  status: true,
  toast: true,
}

const calls = atom({ plugin: 'lead-console', key: 'calls' } as const, [], { shape: 'calls-1' })
const tasks = atom({ plugin: 'lead-console', key: 'tasks' } as const, [], { shape: 'tasks-1' })
const turn = atom(
  { plugin: 'lead-console', key: 'turn' } as const,
  { isRunning: false, startedAt: 0, durationMs: 0 },
  { shape: 'turn-1' },
)
const config = atom({ plugin: 'lead-console', key: 'config' } as const, DEFAULT_CONFIG, {
  shape: 'config-1',
})
const ideas = atom({ plugin: 'lead-console', key: 'ideas' } as const, [], { shape: 'ideas-1' })
const tab = atom({ plugin: 'lead-console', key: 'tab' } as const, 'progress')
const now = atom({ plugin: 'lead-console', key: 'now' } as const, 0)
const themeNote = atom({ plugin: 'lead-console', key: 'themeNote' } as const, '')

const PRIORITY_NAMES: Record<Priority, string> = { 1: 'Cao', 2: 'Vừa', 3: 'Thấp' }
const TAB_NAMES: Record<Tab, string> = { progress: 'Tiến trình', look: 'Giao diện', ideas: 'Ý tưởng' }

const HELP = [
  '/console                      mở panel',
  '/console close                đóng panel',
  '/console theme <tên>          default | paper | night | contrast',
  '/console accent <#rrggbb|off> đổi màu nhấn',
  '/console band|status|toast on|off',
  '/console idea <nội dung>      thêm ý tưởng',
].join('\n')

function seconds(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))

  return total < 60 ? `${total}s` : `${Math.floor(total / 60)}m ${total % 60}s`
}

function short(text: string, max = 60): string {
  const line = text.split('\n')[0] ?? ''

  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

/** One short line saying what a call is about. */
function detailOf(input: object): string {
  const fields = input as Record<string, unknown>

  for (const name of ['description', 'file_path', 'command', 'pattern', 'query', 'url', 'skill']) {
    const value = fields[name]

    if (typeof value === 'string' && value !== '') {
      return short(name === 'file_path' ? (value.split('/').pop() ?? value) : value)
    }
  }

  return ''
}

/** What is saved, read from anything: an old or hand-edited file keeps what is valid. */
function parseSaved(value: unknown): { config: Config; ideas: Idea[] } {
  const saved = (typeof value === 'object' && value !== null ? value : {}) as {
    config?: Partial<Config>
    ideas?: unknown
  }
  const merged: Config = { ...DEFAULT_CONFIG, ...saved.config }
  const list = Array.isArray(saved.ideas) ? (saved.ideas as Partial<Idea>[]) : []

  return {
    config: {
      ...merged,
      theme: Object.hasOwn(THEME_NAMES, merged.theme) ? merged.theme : 'default',
      accent: isHex(merged.accent) ? merged.accent : null,
    },
    ideas: list
      .filter(one => typeof one?.text === 'string')
      .map((one, index) => ({
        id: typeof one.id === 'number' ? one.id : index + 1,
        text: String(one.text),
        priority: one.priority === 1 || one.priority === 3 ? one.priority : 2,
        starred: one.starred === true,
        done: one.done === true,
      })),
  }
}

function isHex(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)
}

function sortIdeas(list: readonly Idea[]): Idea[] {
  return [...list].sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      Number(b.starred) - Number(a.starred) ||
      a.priority - b.priority ||
      a.id - b.id,
  )
}

async function dataPath($: EngineInterface): Promise<string> {
  return `${await $.session.root()}/${DATA_FILE}`
}

/** The project's file where it has one, else what this machine stored. */
async function load($: EngineInterface): Promise<void> {
  const path = await dataPath($)
  let value: unknown = await $.store.get('data')

  if (await $.fs.exists(path)) {
    try {
      value = JSON.parse(await $.fs.read(path))
    } catch {
      $.ui.toast(`${DATA_FILE} bị lỗi JSON, đang dùng bản lưu trên máy`)
    }
  }

  const saved = parseSaved(value)
  await update($, config, () => saved.config)
  await update($, ideas, () => saved.ideas)
}

async function save($: EngineInterface): Promise<void> {
  const data = { config: await read($, config), ideas: await read($, ideas) }
  await $.store.set('data', data)

  // Only a project that already has the file is written to, and never over
  // a file that does not parse: that one is the person's to mend.
  const path = await dataPath($)

  if (!(await $.fs.exists(path))) {
    return
  }

  try {
    JSON.parse(await $.fs.read(path))
  } catch {
    return
  }

  await $.fs.write(path, `${JSON.stringify(data, null, 2)}\n`)
}

async function applyLook($: EngineInterface, isAsked: boolean): Promise<void> {
  const { theme, accent } = await read($, config)
  const look = buildLook(theme, accent)
  let note = ''

  if (look === null) {
    // Clearing drops any mod's theme, so only on the person's ask.
    if (isAsked) {
      await $.theme.clear()
    }
  } else {
    try {
      const set = await $.theme.set(look)
      note = set.isDrawn ? '' : set.reason
    } catch {
      const set = await $.theme.set({ colors: look.colors })
      note = set.isDrawn ? 'Đã đổi màu, bản này không nhận kiểu bong bóng.' : set.reason
    }
  }

  await update($, themeNote, () => note)
}

async function refreshStatus($: EngineInterface): Promise<void> {
  if (!(await read($, config)).status) {
    $.ui.status(undefined)

    return
  }

  const current = await read($, turn)
  const mine = (await read($, calls)).filter(call => call.startedAt >= current.startedAt)
  const running = mine.filter(call => call.status === 'running')
  const last = running[running.length - 1]

  if (current.isRunning) {
    $.ui.status(last ? `▶ ${last.tool} ${last.detail}`.trim() : '… đang suy nghĩ')
  } else {
    $.ui.status(
      current.durationMs > 0
        ? `✓ Lượt trước ${seconds(current.durationMs)} · ${mine.length} công cụ`
        : undefined,
    )
  }
}

async function setConfig($: EngineInterface, change: Partial<Config>): Promise<void> {
  await update($, config, old => ({ ...old, ...change }))

  if ('theme' in change || 'accent' in change) {
    await applyLook($, true)
  }

  if ('status' in change) {
    await refreshStatus($)
  }

  await save($)
}

async function changeIdeas($: EngineInterface, change: (list: Idea[]) => Idea[]): Promise<void> {
  await update($, ideas, change)
  await save($)
}

async function addIdea($: EngineInterface, text: string): Promise<boolean> {
  const trimmed = text.trim()

  if (trimmed === '') {
    return false
  }

  await changeIdeas($, list => [
    ...list,
    {
      id: Math.max(0, ...list.map(one => one.id)) + 1,
      text: trimmed,
      priority: 2,
      starred: false,
      done: false,
    },
  ])

  return true
}

async function editIdea($: EngineInterface, id: number, change: (one: Idea) => Idea): Promise<void> {
  await changeIdeas($, list => list.map(one => (one.id === id ? change(one) : one)))
}

/** Follows the model's task list from the calls that write it. */
async function trackTasks(
  $: EngineInterface,
  tool: string,
  input: Record<string, unknown>,
  result: unknown,
): Promise<void> {
  if (tool === 'TaskCreate') {
    const made = (result as { task?: { id?: string; subject?: string } } | undefined)?.task

    if (made?.id !== undefined) {
      const task: Task = { id: made.id, subject: made.subject ?? '', status: 'pending' }
      await update($, tasks, list => [...list.filter(one => one.id !== task.id), task])
    }
  } else if (tool === 'TaskUpdate') {
    const id = String(input.taskId)
    const status = input.status as string | undefined
    const before = (await read($, tasks)).find(one => one.id === id)

    await update($, tasks, list =>
      status === 'deleted'
        ? list.filter(one => one.id !== id)
        : list.map(one =>
            one.id === id
              ? {
                  ...one,
                  subject: typeof input.subject === 'string' ? input.subject : one.subject,
                  status: (status as Task['status'] | undefined) ?? one.status,
                }
              : one,
          ),
    )

    if (status === 'completed' && before && before.status !== 'completed') {
      if ((await read($, config)).toast) {
        $.ui.toast(`✓ Xong việc: ${short(before.subject)}`)
      }
    }
  } else if (tool === 'TodoWrite' && Array.isArray(input.todos)) {
    const todos = input.todos as { content: string; status: Task['status'] }[]
    await update($, tasks, () =>
      todos.map((todo, index) => ({ id: String(index), subject: todo.content, status: todo.status })),
    )
  }
}

async function openPane($: EngineInterface) {
  return $.ui.open({ id: PANE, title: TITLE })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'console',
      description: 'Console tùy chỉnh: giao diện, tiến trình, ý tưởng',
      argumentHint: '[theme|accent|band|status|toast|idea|close|help]',
    })
    await load($)
    await applyLook($, false)
    void openPane($)

    // The elapsed times move once a second, and only while something runs.
    $.clock.every(1000, async () => {
      if ((await read($, turn)).isRunning) {
        const time = await $.clock.now()
        await update($, now, () => time)
      }
    })

    return next(e)
  })

  on('command.run', { command: 'console' }, async ($, e) => {
    const [verb = '', ...rest] = e.args.trim().split(/\s+/)
    const value = rest.join(' ')

    if (verb === '') {
      const opened = await openPane($)

      return { text: opened.isPlaced ? 'Đã mở Console.' : `Chưa mở được panel: ${opened.reason}` }
    }

    if (verb === 'close') {
      await $.ui.close({ id: PANE })

      return { text: 'Đã đóng Console.' }
    }

    if (verb === 'theme' && Object.hasOwn(THEME_NAMES, value)) {
      await setConfig($, { theme: value as ThemeName })

      return { text: `Theme: ${THEME_NAMES[value as ThemeName]}` }
    }

    if (verb === 'accent' && (value === 'off' || isHex(value))) {
      await setConfig($, { accent: value === 'off' ? null : value })

      return { text: value === 'off' ? 'Đã bỏ màu nhấn riêng.' : `Màu nhấn: ${value}` }
    }

    if ((verb === 'band' || verb === 'status' || verb === 'toast') && (value === 'on' || value === 'off')) {
      await setConfig($, { [verb]: value === 'on' })

      return { text: `${verb}: ${value}` }
    }

    if (verb === 'idea' && (await addIdea($, value))) {
      return { text: `Đã thêm ý tưởng: ${value}` }
    }

    return { text: HELP }
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      const startedAt = await $.clock.now()
      await update($, turn, () => ({ isRunning: true, startedAt, durationMs: 0 }))
      await update($, now, () => startedAt)
      await refreshStatus($)
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      await update($, turn, old => ({ ...old, isRunning: false, durationMs: e.durationMs }))
      await refreshStatus($)

      if ((await read($, config)).toast && !e.isAborted) {
        const { startedAt } = await read($, turn)
        const mine = (await read($, calls)).filter(call => call.startedAt >= startedAt)
        const failed = mine.filter(call => call.status === 'error').length
        const head = e.reason === 'answer' ? '✓ Xong' : '✗ Dừng'
        const tail = failed > 0 ? ` · ${failed} lỗi` : ''

        $.ui.toast(`${head} sau ${seconds(e.durationMs)} · ${mine.length} công cụ${tail}`)
      }
    }

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const call: Call = {
      id: e.tool_use_id,
      tool: String(e.tool),
      detail: detailOf(e),
      status: 'running',
      startedAt: await $.clock.now(),
      isAgent: e.agentId !== undefined,
    }
    await update($, calls, list => [...list, call].slice(-KEPT_CALLS))
    await refreshStatus($)

    const finish = async (status: Call['status']) => {
      const endedAt = await $.clock.now()
      await update($, calls, list =>
        list.map(one => (one.id === call.id ? { ...one, status, endedAt } : one)),
      )
      await refreshStatus($)
    }

    let ran
    try {
      ran = await next(e)
    } catch (error) {
      await finish('error')
      throw error
    }

    const isDenied = 'deny' in ran && ran.deny !== undefined
    await finish(isDenied ? 'denied' : ran.isError ? 'error' : 'done')

    if (!isDenied && !ran.isError) {
      await trackTasks($, call.tool, e as unknown as Record<string, unknown>, ran.result)
    }

    return ran
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || !(await read($, config)).band) {
      return next(e)
    }

    const current = await read($, turn)
    const mine = (await read($, calls)).filter(call => call.startedAt >= current.startedAt)
    const running = mine.filter(call => call.status === 'running')
    const last = running[running.length - 1]
    const top = sortIdeas(await read($, ideas)).find(one => !one.done)
    const { Box, Button, Text } = $.ui.resolve(e)

    const line = current.isRunning
      ? `▶ ${last ? `${last.tool} ${last.detail}` : 'đang suy nghĩ'} · ${mine.length - running.length} bước xong`
      : top
        ? `★ Việc nâng cấp tiếp theo: ${short(top.text, 50)}`
        : 'Console sẵn sàng'

    return (
      <Box gap="sm">
        <Text dimColor>{line}</Text>
        <Button key="open-console" label="Console" onPress={async () => void (await openPane($))} />
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text, Progress, Input } = $.ui.resolve(e)
    const shown = await read($, tab)
    const settings = await read($, config)

    const tabs = (
      <Box gap="sm">
        {(Object.keys(TAB_NAMES) as Tab[]).map(name => (
          <Button
            key={`tab-${name}`}
            label={TAB_NAMES[name]}
            variant={shown === name ? 'primary' : 'secondary'}
            onPress={async () => void (await update($, tab, () => name))}
          />
        ))}
      </Box>
    )

    let body

    if (shown === 'progress') {
      const current = await read($, turn)
      const time = await read($, now)
      const mine = (await read($, calls)).filter(call => call.startedAt >= current.startedAt)
      const running = mine.filter(call => call.status === 'running')
      const finished = mine.filter(call => call.status !== 'running')
      const list = await read($, tasks)
      const done = list.filter(one => one.status === 'completed').length

      body = (
        <Box flexDirection="column" gap="sm">
          <Text weight="bold">
            {current.isRunning
              ? `Đang làm việc · ${seconds(time - current.startedAt)}`
              : current.durationMs > 0
                ? `Đã xong · ${seconds(current.durationMs)}`
                : 'Đang rảnh'}
          </Text>
          {running.map(call => (
            <Text color="warning">
              ▶ {call.isAgent ? '↳ ' : ''}
              {call.tool} {call.detail} ({seconds(time - call.startedAt)})
            </Text>
          ))}
          {list.length > 0 && (
            <Box flexDirection="column">
              <Progress label="Danh sách việc" value={done} max={list.length} valueText={`${done}/${list.length}`} />
              {list.map(one => (
                <Text dimColor={one.status === 'completed'}>
                  {one.status === 'completed' ? '✓' : one.status === 'in_progress' ? '▶' : '○'} {one.subject}
                </Text>
              ))}
            </Box>
          )}
          <Box flexDirection="column">
            <Text dimColor>Bước đã qua: {finished.length}</Text>
            {finished.slice(-15).map(call => (
              <Text dimColor={call.status === 'done'} color={call.status === 'done' ? 'text' : 'error'}>
                {call.status === 'done' ? '✓' : call.status === 'denied' ? '⊘' : '✗'} {call.isAgent ? '↳ ' : ''}
                {call.tool} {call.detail} ({seconds((call.endedAt ?? call.startedAt) - call.startedAt)})
              </Text>
            ))}
          </Box>
        </Box>
      )
    } else if (shown === 'look') {
      const note = await read($, themeNote)
      const toggles = [
        ['band', 'Dải thông tin'],
        ['status', 'Dòng trạng thái'],
        ['toast', 'Thông báo khi xong'],
      ] as const

      body = (
        <Box flexDirection="column" gap="sm">
          <Text weight="bold">Theme</Text>
          <Box gap="sm" flexWrap="wrap">
            {(Object.keys(THEME_NAMES) as ThemeName[]).map(name => (
              <Button
                key={`theme-${name}`}
                label={THEME_NAMES[name]}
                variant={settings.theme === name ? 'primary' : 'secondary'}
                onPress={() => setConfig($, { theme: name })}
              />
            ))}
          </Box>
          <Input
            key="accent"
            label="Màu nhấn"
            placeholder="#ff8800, hoặc off"
            value={settings.accent ?? ''}
            onSubmit={async value => {
              const text = value.trim()

              if (text === 'off' || text === '') {
                await setConfig($, { accent: null })
              } else if (isHex(text)) {
                await setConfig($, { accent: text })
              } else {
                $.ui.toast('Màu cần dạng #rrggbb, ví dụ #ff8800')
              }
            }}
          />
          {note !== '' && <Text color="warning">{note}</Text>}
          <Text weight="bold">Hiển thị</Text>
          {toggles.map(([name, label]) => (
            <Box gap="sm">
              <Button
                key={`toggle-${name}`}
                label={settings[name] ? 'Bật' : 'Tắt'}
                variant={settings[name] ? 'primary' : 'secondary'}
                onPress={async () => setConfig($, { [name]: !(await read($, config))[name] })}
              />
              <Text>{label}</Text>
            </Box>
          ))}
        </Box>
      )
    } else {
      const list = sortIdeas(await read($, ideas))
      const nextId = Math.max(0, ...list.map(one => one.id)) + 1

      body = (
        <Box flexDirection="column" gap="sm">
          <Text weight="bold">Dự định nâng cấp</Text>
          <Input
            // A new key after each add gives an empty field.
            key={`new-idea-${nextId}`}
            placeholder="Ý tưởng mới, Enter để thêm"
            submitLabel="thêm"
            onSubmit={async value => void (await addIdea($, value))}
          />
          {list.length === 0 && <Text dimColor>Chưa có ý tưởng nào.</Text>}
          {list.map(idea => (
            <Box key={`idea-${idea.id}`} flexDirection="column">
              <Text dimColor={idea.done} strikethrough={idea.done}>
                {idea.starred ? '★ ' : ''}
                {idea.text}
              </Text>
              <Box gap="sm">
                <Button
                  key={`priority-${idea.id}`}
                  label={`Ưu tiên: ${PRIORITY_NAMES[idea.priority]}`}
                  onPress={() =>
                    editIdea($, idea.id, one => ({ ...one, priority: ((one.priority % 3) + 1) as Priority }))
                  }
                />
                <Button
                  key={`star-${idea.id}`}
                  label={idea.starred ? 'Bỏ sao' : 'Gắn sao'}
                  onPress={() => editIdea($, idea.id, one => ({ ...one, starred: !one.starred }))}
                />
                <Button
                  key={`done-${idea.id}`}
                  label={idea.done ? 'Mở lại' : 'Xong'}
                  onPress={() => editIdea($, idea.id, one => ({ ...one, done: !one.done }))}
                />
                <Button
                  key={`delete-${idea.id}`}
                  label="Xóa"
                  onPress={() => changeIdeas($, all => all.filter(one => one.id !== idea.id))}
                />
              </Box>
            </Box>
          ))}
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap="md">
        {tabs}
        {body}
      </Box>
    )
  })
}
