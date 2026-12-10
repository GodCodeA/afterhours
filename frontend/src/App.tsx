import { useState } from 'react'
import { ChatPage } from './pages/ChatPage'
import type { AppSection } from './types/navigation'

function App() {
  const [activePage, setActivePage] = useState<AppSection>('chat')

  return <ChatPage activePage={activePage} onNavigate={setActivePage} />
}

export default App
