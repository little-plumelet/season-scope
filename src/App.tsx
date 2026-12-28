import {
  HashRouter,
  NavLink,
  Outlet,
  Route,
  Routes,
  useMatch,
} from 'react-router-dom'

import { Home } from './popup/pages/Home'
import { ShowPage } from './popup/pages/ShowPage'
import { TrackedPage } from './popup/pages/TrackedPage'
import { AboutFooter, AboutPage } from './popup/pages/AboutPage'
import { PrivacyPage } from './popup/pages/PrivacyPage'

function NotFound() {
  return (
    <section className="content-panel">
      <p className="eyebrow">404</p>
      <h1>That page is out of scope.</h1>
      <NavLink className="text-link" to="/">
        Return home
      </NavLink>
    </section>
  )
}

function AppLayout() {
  const isAbout = useMatch('/about')

  return (
    <div className="app-layout">
      <header className="site-header">
        <NavLink className="brand" to="/" aria-label="seasonScope home">
          <img className="brand-mark" src="/icon-32.png" alt="" />
          <span>seasonScope</span>
        </NavLink>
        <nav className="app-nav" aria-label="Main">
          <NavLink to="/" end>
            Search
          </NavLink>
          <NavLink to="/tracked">Tracked</NavLink>
          <NavLink to="/about">About</NavLink>
        </nav>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
      {isAbout ? (
        <AboutFooter />
      ) : (
        <footer className="site-footer">
          <p>Local-first · Powered by TVmaze · No account</p>
          <nav aria-label="Footer">
            <NavLink to="/about">About product</NavLink>
            <NavLink to="/privacy">Privacy notice</NavLink>
          </nav>
        </footer>
      )}
    </div>
  )
}

function App() {
  return (
    <div className="app-shell">
      <HashRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/tracked" element={<TrackedPage />} />
            <Route path="/show/:id" element={<ShowPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </HashRouter>
    </div>
  )
}

export default App
