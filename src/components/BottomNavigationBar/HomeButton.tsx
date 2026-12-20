import { usePrimaryPage } from '@/PageManager'
import { HouseIcon } from '@phosphor-icons/react'
import BottomNavigationBarItem from './BottomNavigationBarItem'

export default function HomeButton() {
  const { navigate, current, display } = usePrimaryPage()
  const active = current === 'home' && display

  return (
    <BottomNavigationBarItem label="Mijn mensen" active={active} onClick={() => navigate('home')}>
      <HouseIcon weight={active ? 'fill' : 'regular'} />
    </BottomNavigationBarItem>
  )
}
