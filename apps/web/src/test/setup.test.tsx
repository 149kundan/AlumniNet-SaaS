
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

function TestComponent() {
  return <h1>AlumniNet Testing Works!</h1>;
}

describe('Frontend testing setup', () => {
  it('renders a React component successfully', () => {
    render(<TestComponent />);

    expect(
      screen.getByText('AlumniNet Testing Works!'),
    ).toBeInTheDocument();
  });
});