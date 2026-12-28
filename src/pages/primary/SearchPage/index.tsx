import ToriEventHero from '@/components/ToriEventHero'
import { NewsDirectory } from '@/components/ToriNews'
import SearchBar from '@/components/SearchBar'
import SearchHistory from '@/components/SearchHistory'
import SearchResult from '@/components/SearchResult'
import PrimaryPageLayout, { TPrimaryPageLayoutRef } from '@/layouts/PrimaryPageLayout'
import storage from '@/services/local-storage.service'
import { TPageRef, TSearchParams } from '@/types'
import { forwardRef, useImperativeHandle, useRef, useState } from 'react'

const SearchPage = forwardRef<TPageRef>((_, ref) => {
  const layout = useRef<TPrimaryPageLayoutRef>(null)
  const [input, setInput] = useState('')
  const [params, setParams] = useState<TSearchParams | null>(null)
  const [history, setHistory] = useState(() => storage.getSearchHistory())
  useImperativeHandle(
    ref,
    () => ({
      scrollToTop: (behavior?: ScrollBehavior) => layout.current?.scrollToTop(behavior)
    }),
    []
  )

  return (
    <PrimaryPageLayout ref={layout} pageName="search" title="Ontdekken" displayScrollToTopButton>
      <section className="bg-card mx-3 mt-4 rounded-2xl border p-4 sm:mx-5 sm:p-6">
        <h1 className="font-display text-xl font-bold tracking-tight">Vind mensen en berichten</h1>
        <p className="text-muted-foreground mt-1 mb-4 text-sm">
          Zoek op naam of onderwerp en volg de mensen die je wilt terugzien.
        </p>
        <SearchBar
          input={input}
          setInput={setInput}
          onSearch={(next) => {
            setParams(next)
            if (next?.input) setInput(next.input)
          }}
          onSaveHistory={(value) => {
            if (!value.trim()) return
            storage.addSearchHistory(value.trim())
            setHistory(storage.getSearchHistory())
          }}
        />
      </section>
      {!params && !input.trim() && (
        <>
          <ToriEventHero inDiscovery />
          <NewsDirectory />
        </>
      )}
      {params ? (
        <SearchResult searchParams={params} />
      ) : (
        <SearchHistory
          history={history}
          onSelect={setInput}
          onRemove={(index) => {
            storage.removeSearchHistory(index)
            setHistory(storage.getSearchHistory())
          }}
          onClear={() => {
            storage.clearSearchHistory()
            setHistory([])
          }}
        />
      )}
    </PrimaryPageLayout>
  )
})
SearchPage.displayName = 'SearchPage'
export default SearchPage
