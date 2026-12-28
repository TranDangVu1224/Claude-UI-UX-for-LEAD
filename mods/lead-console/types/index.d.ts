export type Call = {
  id: string
  tool: string
  detail: string
  status: 'running' | 'done' | 'error' | 'denied'
  startedAt: number
  endedAt?: number
  isAgent: boolean
}

export type Task = {
  id: string
  subject: string
  status: 'pending' | 'in_progress' | 'completed'
}

export type Turn = { isRunning: boolean; startedAt: number; durationMs: number }

export type ThemeName = 'default' | 'paper' | 'night' | 'contrast'

export type Config = {
  theme: ThemeName
  accent: string | null
  band: boolean
  status: boolean
  toast: boolean
}

export type Priority = 1 | 2 | 3

export type Idea = {
  id: number
  text: string
  priority: Priority
  starred: boolean
  done: boolean
}

export type Tab = 'progress' | 'look' | 'ideas'

declare module 'claude-code' {
  interface PluginState {
    'lead-console': {
      calls: Shaped<Call[]>
      tasks: Shaped<Task[]>
      turn: Shaped<Turn>
      config: Shaped<Config>
      ideas: Shaped<Idea[]>
      tab: Tab
      now: number
      themeNote: string
    }
  }
}
