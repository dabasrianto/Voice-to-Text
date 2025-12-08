import { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Voice Transcription App',
    short_name: 'VoiceApp',
    description: 'Real-time voice transcription with AI summary',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#7c3aed',
    icons: [
      {
        src: '/favicon.ico',
        sizes: 'any',
        type: 'image/x-icon',
      },
      {
        src: 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=192&h=192&fit=crop&q=80', // Placeholder icon
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=512&h=512&fit=crop&q=80', // Placeholder icon
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  }
}
