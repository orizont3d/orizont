import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StoryList } from './StoryList';
import type { Story } from '../core/stories';

const story = { id: 's1', place: 'x', title: { ro: 'Titlu', en: 'Title' }, objective: { ro: 'Ce?', en: 'What?' }, steps: [{ duration: 5 }, { duration: 7 }] } as unknown as Story;

describe('StoryList', () => {
  it('lists each story as a button with its title and length, and says what it asks', () => {
    const html = renderToStaticMarkup(<StoryList stories={[story]} lang="en" onPlay={() => {}} />);
    expect(html).toContain('<button type="button" class="chip" aria-pressed="false"');
    expect(html).toContain('Title');
    expect(html).toContain('0:12');
    expect(html).toContain('What? (2 steps, 0:12)');
  });
  it('counts the steps the reader sees: a Story-only step (`clip: false`, unchecked) is neither counted nor timed', () => {
    const withHidden = { ...story, steps: [{ duration: 5 }, { duration: 9, clip: false }, { duration: 7 }] } as unknown as Story;
    expect(renderToStaticMarkup(<StoryList stories={[withHidden]} lang="en" onPlay={() => {}} />)).toContain('What? (2 steps, 0:12)');
  });
  it('says so when the place has no story, in the language asked', () => {
    expect(renderToStaticMarkup(<StoryList stories={[]} lang="ro" onPlay={() => {}} />)).toContain('Acest loc nu are încă povești.');
  });
  it('marks the active story', () => {
    expect(renderToStaticMarkup(<StoryList stories={[story]} lang="en" activeId="s1" onPlay={() => {}} />)).toContain('aria-pressed="true"');
  });
});
