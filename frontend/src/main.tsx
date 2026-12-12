import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { configureAuth } from './auth/amplify'
import './index.css'
import { routes } from './routes'
import { applyMotionSetting } from './ui/motion'

applyMotionSetting()
configureAuth()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={createBrowserRouter(routes)} />
  </StrictMode>,
)
