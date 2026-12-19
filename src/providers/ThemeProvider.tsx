import { StorageKey } from '@/constants'
import { updateNativeAppearance } from '@/lib/native-appearance'
import storage from '@/services/local-storage.service'
import { TTheme, TThemeSetting } from '@/types'
import { createContext, useContext, useEffect, useState } from 'react'

type ThemeProviderState = {
  theme: TTheme
  themeSetting: TThemeSetting
  setThemeSetting: (themeSetting: TThemeSetting) => void
}

const ThemeProviderContext = createContext<ThemeProviderState | undefined>(undefined)

const updateThemeColor = (currentTheme: TTheme, setting: TThemeSetting) => {
  const themeColor =
    currentTheme === 'light' ? '#FCFBF5' : currentTheme === 'pure-black' ? '#000000' : '#151519'
  document
    .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute('content', themeColor)
  void updateNativeAppearance(themeColor, currentTheme !== 'light', setting).catch((error) => {
    console.error('[native] failed to update system bar appearance:', error)
  })
}

const resolveTheme = (setting: TThemeSetting): TTheme =>
  setting === 'system'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
    : setting

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeSetting, setThemeSetting] = useState<TThemeSetting>(
    (localStorage.getItem(StorageKey.THEME_SETTING) as TThemeSetting) ?? 'system'
  )
  const [theme, setTheme] = useState<TTheme>(() => resolveTheme(themeSetting))

  useEffect(() => {
    if (themeSetting !== 'system') {
      setTheme(themeSetting)
      return
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (e: MediaQueryListEvent) => {
      setTheme(e.matches ? 'dark' : 'light')
    }
    mediaQuery.addEventListener('change', handleChange)
    setTheme(mediaQuery.matches ? 'dark' : 'light')

    return () => {
      mediaQuery.removeEventListener('change', handleChange)
    }
  }, [themeSetting])

  useEffect(() => {
    const updateTheme = async () => {
      const root = window.document.documentElement
      root.classList.remove('light', 'dark')
      root.classList.add(theme === 'pure-black' ? 'dark' : theme)

      if (theme === 'pure-black') {
        root.classList.add('pure-black')
      } else {
        root.classList.remove('pure-black')
      }
    }
    updateTheme()
    updateThemeColor(theme, themeSetting)
  }, [theme, themeSetting])

  const updateThemeSetting = (themeSetting: TThemeSetting) => {
    storage.setThemeSetting(themeSetting)
    setThemeSetting(themeSetting)
    setTheme(resolveTheme(themeSetting))
  }

  return (
    <ThemeProviderContext.Provider
      value={{
        theme,
        themeSetting,
        setThemeSetting: updateThemeSetting
      }}
    >
      {children}
    </ThemeProviderContext.Provider>
  )
}

export const useTheme = () => {
  const context = useContext(ThemeProviderContext)

  if (context === undefined) throw new Error('useTheme must be used within a ThemeProvider')

  return context
}
