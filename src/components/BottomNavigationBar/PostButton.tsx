import { useOpenNewPost } from '@/components/NewPost'
import { useNostr } from '@/providers/NostrProvider'
import { PlusCircleIcon } from '@phosphor-icons/react'
import BottomNavigationBarItem from './BottomNavigationBarItem'

export default function PostButton() {
  const { checkLogin } = useNostr()
  const openNewPost = useOpenNewPost()

  return (
    <BottomNavigationBarItem label="Plaatsen" onClick={() => checkLogin(openNewPost)}>
      <span className="tori-nav-create">
        <PlusCircleIcon weight="fill" className="size-6!" />
      </span>
    </BottomNavigationBarItem>
  )
}
