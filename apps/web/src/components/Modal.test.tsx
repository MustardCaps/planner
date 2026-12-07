import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Modal } from '@/components/Modal';

describe('Modal', () => {
  it('is a dialog with a name and a description for screen readers', () => {
    render(
      <Modal
        title="Sharing"
        description="Choose who can see this project."
        open
        onOpenChange={() => {}}
      >
        <button type="button">Save</button>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Sharing' });
    expect(dialog).toHaveAccessibleDescription('Choose who can see this project.');
  });
});
