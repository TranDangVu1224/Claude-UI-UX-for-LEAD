import type { ThemeSetArgs, ThemeStyle } from 'claude-code'

import type { ThemeName } from '../types'
import { makeColors } from './make-colors.js'

export const THEME_NAMES: Record<ThemeName, string> = {
  default: 'Mặc định',
  paper: 'Giấy ấm',
  night: 'Đêm xanh',
  contrast: 'Tương phản cao',
}

type Definition = Omit<Parameters<typeof makeColors>[0], 'label'>

const DEFINITIONS: Record<ThemeName, Definition> = {
  default: {},
  paper: {
    roles: { accent: '#2f5d8c', danger: '#b3392f', success: '#4e7d3a', warning: '#a86f14' },
    light: {
      gray: {
        anchors: {
          'surface-0': '#efe6d3',
          'surface-1': '#f4ecdc',
          'surface-2': '#faf5e9',
          'text-primary': '#2a241d',
          'text-secondary': '#544a3d',
          'text-muted': '#6a5f50',
        },
      },
    },
    dark: {
      gray: {
        anchors: {
          'surface-0': '#1f1a15',
          'surface-1': '#28221b',
          'surface-2': '#312a22',
          'surface-3': '#3a3229',
          'text-primary': '#f0e7d7',
          'text-secondary': '#cfc4b2',
          'text-muted': '#aca08d',
        },
      },
    },
  },
  night: {
    only: 'dark',
    roles: { accent: '#6ea8fe' },
    dark: {
      gray: {
        anchors: {
          'surface-0': '#0d1420',
          'surface-1': '#131c2b',
          'surface-2': '#182334',
          'surface-3': '#1e2a3d',
          'text-primary': '#e8eef8',
          'text-secondary': '#bcc8da',
          'text-muted': '#98a6bd',
        },
      },
    },
  },
  contrast: {
    contrast: 'more',
    roles: { accent: '#0a5fd6' },
    light: {
      gray: {
        anchors: {
          'surface-0': '#f2f2f2',
          'surface-1': '#f8f8f8',
          'surface-2': '#ffffff',
          'text-primary': '#000000',
          'text-secondary': '#1a1a1a',
          'text-muted': '#333333',
        },
      },
    },
    dark: {
      gray: {
        anchors: {
          'surface-0': '#000000',
          'surface-1': '#0a0a0a',
          'surface-2': '#111111',
          'surface-3': '#161616',
          'text-primary': '#ffffff',
          'text-secondary': '#eeeeee',
          'text-muted': '#cccccc',
        },
      },
    },
  },
}

const bubble = { radius: 14, borderWidth: 1, borderColor: '#8884', paddingX: 14, paddingY: 10 } as const

const STYLES: Partial<Record<ThemeName, ThemeStyle>> = {
  paper: {
    UserMessage: { ...bubble, radius: 6 },
    ToolUse: { radius: 6, paddingX: 8 },
  },
  night: {
    UserMessage: bubble,
    ToolUse: { radius: 10, borderWidth: 1, borderColor: '#6ea8fe55', paddingX: 8 },
  },
  contrast: {
    UserMessage: { ...bubble, radius: 4, borderWidth: 2, borderColor: '#888' },
    ToolUse: { radius: 4, borderWidth: 1, borderColor: '#888', paddingX: 8 },
  },
}

/** The whole look for a theme and accent, or null for the app's own. */
export function buildLook(name: ThemeName, accent: string | null): ThemeSetArgs | null {
  if (name === 'default' && accent === null) {
    return null
  }

  const definition = DEFINITIONS[name]
  const roles = accent === null ? definition.roles : { ...definition.roles, accent }
  const { theme } = makeColors({ ...definition, label: THEME_NAMES[name], roles })
  const style = STYLES[name]

  return style === undefined ? { colors: theme } : { colors: theme, style }
}
