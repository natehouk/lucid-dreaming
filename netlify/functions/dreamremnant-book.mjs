import { serve } from '../lib/book.mjs';
import { production } from '../lib/context.mjs';

// Netlify needs a literal list here. A test compares it with `paths`.
export const config = {
  path: [
    '/read/2',
    '/read/2/',
    '/read/2/index.html',
    '/read/3',
    '/read/3/',
    '/read/3/index.html',
    '/read/4',
    '/read/4/',
    '/read/4/index.html',
    '/read/5',
    '/read/5/',
    '/read/5/index.html',
    '/read/6',
    '/read/6/',
    '/read/6/index.html',
    '/read/7',
    '/read/7/',
    '/read/7/index.html',
    '/The-Last-Thing-I-Remember-and-Dream-Journal.pdf',
    '/The-Last-Thing-I-Remember.pdf',
    '/The-Last-Thing-I-Remember.epub',
    '/The-Last-Thing-I-Remember.mp3',
    '/The-Last-Thing-I-Remember.md',
  ],
};

export default function handler(request, context) {
  let reads = false;
  try {
    reads = production(context)?.reads(request) === true;
  } catch {
    // Anything unexpected keeps the book closed and still shows the signup page.
    console.error('dreamremnant_book_unavailable');
  }
  return serve(request, reads);
}
