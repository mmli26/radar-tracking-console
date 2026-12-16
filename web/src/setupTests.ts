import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)

// jsdom has no canvas. Drawing is checked in a real browser instead.
HTMLCanvasElement.prototype.getContext = () => null
