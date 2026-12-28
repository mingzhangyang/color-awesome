import './style.css'
import { startAnalytics } from './utils/analytics.js'
import { App } from './App.js'

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
  const app = new App()
  app.init()
  startAnalytics()
})
