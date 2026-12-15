import { Navigate, type RouteObject } from 'react-router'
import { AppLayout, Loading } from './screens/AppLayout'
import { Broken } from './screens/Broken'
import { ForgotPassword } from './screens/ForgotPassword'
import { Overview } from './screens/Overview'
import { Progress } from './screens/Progress'
import { Report } from './screens/Report'
import { Settings } from './screens/Settings'
import { SignIn } from './screens/SignIn'
import { SignUp } from './screens/SignUp'
import { Verify } from './screens/Verify'

export const routes: RouteObject[] = [
  {
    errorElement: <Broken />,
    children: [
      { path: '/signin', element: <SignIn /> },
      { path: '/signup', element: <SignUp /> },
      { path: '/verify', element: <Verify /> },
      { path: '/forgot-password', element: <ForgotPassword /> },
      {
        element: <AppLayout />,
        children: [
          { path: '/', element: <Overview /> },
          { path: '/progress', element: <Progress /> },
          { path: '/check-ins/:number', element: <Report /> },
          { path: '/settings', element: <Settings /> },
          {
            // Fetched when it's needed: the measuring runtime is a large part of the app.
            path: '/check-in',
            lazy: async () => ({ Component: (await import('./screens/CheckIn')).CheckIn }),
            hydrateFallbackElement: <Loading />,
          },
        ],
      },
      // The old name of the progress page, kept for saved links.
      { path: '/history', element: <Navigate to="/progress" replace /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]
