import { readFileSync } from 'node:fs';

// Words live in newsletter/{confirm,book,access}.{html,txt}. The third line of
// the text version is the subject. {{course}}…{{/course}} is kept only for
// people who ticked the course box.
export function render(kind, links, course) {
  const fill = (ext) => {
    const result = readFileSync('newsletter/' + kind + '.' + ext, 'utf8')
      .replace(/\{\{course\}\}([\s\S]*?)\{\{\/course\}\}\n?/g, course ? '$1' : '')
      .replace(/\{\{(\w+)\}\}/g, (_match, name) => {
        if (!links[name]) throw Error('template');
        return links[name];
      });
    return result;
  };
  const text = fill('txt');
  return { subject: text.split('\n')[2], html: fill('html'), text };
}
