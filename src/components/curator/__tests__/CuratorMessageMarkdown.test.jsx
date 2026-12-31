import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import CuratorMessageContent from '../CuratorMessageContent.jsx';

describe('Curator response Markdown', () => {
  it('renders emphasis, headings, lists and responsive table cells without literal markers', () => {
    const {container} = render(<CuratorMessageContent collapsible={false} content={'**Summary**\n\n### Details\n- *Evidence*\n\n| Pipe | Status |\n|---|---|\n| **A** | *Recorded* |'} />);
    expect(screen.getByText('Summary').tagName).toBe('STRONG');
    expect(screen.getByRole('heading',{name:'Details'})).toBeTruthy();
    expect(screen.getByText('Evidence').tagName).toBe('EM');
    expect(container.textContent).not.toContain('**');
    expect(container.querySelector('table')).toBeTruthy();
  });
});
