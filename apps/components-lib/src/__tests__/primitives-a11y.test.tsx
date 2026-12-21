/**
 * jest-axe accessibility tests for components-lib primitives — Issue #1920
 *
 * Covers Button, Card, Input, Select, Textarea, ProgressBar and
 * CampaignActions with @testing-library/react + jest-axe.
 * Target: 85%+ branch coverage on touched components.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { describe, it, expect, vi } from 'vitest';

import { Button } from '../Button';
import { Card, CardHeader, CardBody, CardFooter } from '../Card';
import { Input } from '../Input';
import { Select } from '../Select';
import { Textarea } from '../Textarea';
import { ProgressBar } from '../ProgressBar';
import { CampaignActions } from '../CampaignActions';

expect.extend(toHaveNoViolations);

// ── Button ────────────────────────────────────────────────────────────────────

describe('Button — RTL + axe (#1920)', () => {
  it('passes axe for default primary button', async () => {
    const { container } = render(<Button>Donate now</Button>);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe for all variants', async () => {
    for (const variant of ['primary', 'secondary', 'outline', 'ghost', 'danger'] as const) {
      const { container } = render(<Button variant={variant}>{variant}</Button>);
      expect(await axe(container)).toHaveNoViolations();
    }
  });

  it('passes axe in disabled state', async () => {
    const { container } = render(<Button disabled>Disabled</Button>);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe in loading state', async () => {
    const { container } = render(<Button isLoading>Loading</Button>);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe with aria-label', async () => {
    const { container } = render(
      <Button aria-label="Close dialog">×</Button>
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders all three sizes', () => {
    for (const size of ['sm', 'md', 'lg'] as const) {
      const { unmount } = render(<Button size={size}>{size}</Button>);
      expect(screen.getByRole('button', { name: size })).toBeInTheDocument();
      unmount();
    }
  });

  it('type defaults to button to prevent accidental form submit', () => {
    render(<Button>Test</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });

  it('fullWidth applies w-full class', () => {
    const { container } = render(<Button fullWidth>Full</Button>);
    expect(container.querySelector('button')).toHaveClass('w-full');
  });
});

// ── Card ──────────────────────────────────────────────────────────────────────

describe('Card — RTL + axe (#1920)', () => {
  it('passes axe for default variant', async () => {
    const { container } = render(<Card>Content</Card>);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe for all variants', async () => {
    for (const variant of ['default', 'compact', 'highlighted'] as const) {
      const { container } = render(<Card variant={variant}>Card</Card>);
      expect(await axe(container)).toHaveNoViolations();
    }
  });

  it('renders children', () => {
    render(<Card>Hello Card</Card>);
    expect(screen.getByText('Hello Card')).toBeInTheDocument();
  });

  it('renders with Header, Body and Footer sub-components', () => {
    render(
      <Card>
        <CardHeader>Title</CardHeader>
        <CardBody>Body text</CardBody>
        <CardFooter>Actions</CardFooter>
      </Card>
    );
    expect(screen.getByText('Title')).toBeInTheDocument();
    expect(screen.getByText('Body text')).toBeInTheDocument();
    expect(screen.getByText('Actions')).toBeInTheDocument();
  });

  it('hoverable card has cursor-pointer class', () => {
    const { container } = render(<Card hoverable>Hover me</Card>);
    expect(container.firstChild).toHaveClass('cursor-pointer');
  });

  it('applies legacy padding sm via padding prop', () => {
    const { container } = render(<Card padding="sm">Legacy</Card>);
    expect(container.firstChild).toHaveClass('p-3');
  });

  it('applies legacy padding lg via padding prop', () => {
    const { container } = render(<Card padding="lg">Large</Card>);
    expect(container.firstChild).toHaveClass('p-6');
  });
});

// ── Input ─────────────────────────────────────────────────────────────────────

describe('Input — RTL + axe (#1920)', () => {
  it('passes axe with label', async () => {
    const { container } = render(<Input label="Email" type="email" />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe in error state', async () => {
    const { container } = render(
      <Input label="Email" error="Please enter a valid email" />
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe with helper text', async () => {
    const { container } = render(
      <Input label="Username" helperText="Must be unique" />
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe for required input', async () => {
    const { container } = render(<Input label="Name" required />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders with placeholder', () => {
    render(<Input label="Amount" placeholder="e.g. 100" />);
    expect(screen.getByPlaceholderText('e.g. 100')).toBeInTheDocument();
  });

  it('marks input aria-invalid when error is set', () => {
    render(<Input label="Amount" error="Too small" />);
    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('calls onChange when value changes', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Input label="Name" onChange={onChange} />);
    await user.type(screen.getByRole('textbox'), 'Alice');
    expect(onChange).toHaveBeenCalled();
  });

  it('disabled input is not interactable', () => {
    render(<Input label="Name" disabled />);
    expect(screen.getByRole('textbox')).toBeDisabled();
  });
});

// ── Select ────────────────────────────────────────────────────────────────────

describe('Select — RTL + axe (#1920)', () => {
  const options = [
    { value: 'education', label: 'Education' },
    { value: 'health', label: 'Health' },
    { value: 'environment', label: 'Environment' },
  ];

  it('passes axe with label and options', async () => {
    const { container } = render(
      <Select label="Category" options={options} />
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe in error state', async () => {
    const { container } = render(
      <Select label="Category" options={options} error="Please select a category" />
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders all options', () => {
    render(<Select label="Category" options={options} />);
    expect(screen.getByRole('option', { name: 'Education' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Health' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Environment' })).toBeInTheDocument();
  });

  it('renders placeholder as first option', () => {
    render(
      <Select label="Category" options={options} placeholder="Choose one…" />
    );
    expect(screen.getByRole('option', { name: 'Choose one…' })).toBeInTheDocument();
  });

  it('calls onChange on selection', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Select label="Category" options={options} onChange={onChange} />);
    await user.selectOptions(screen.getByRole('combobox'), 'health');
    expect(onChange).toHaveBeenCalled();
  });

  it('renders disabled option', () => {
    const opts = [{ value: 'x', label: 'Unavailable', disabled: true }, ...options];
    render(<Select label="Category" options={opts} />);
    const opt = screen.getByRole('option', { name: 'Unavailable' }) as HTMLOptionElement;
    expect(opt.disabled).toBe(true);
  });
});

// ── Textarea ──────────────────────────────────────────────────────────────────

describe('Textarea — RTL + axe (#1920)', () => {
  it('passes axe with label', async () => {
    const { container } = render(
      <Textarea label="Description" rows={3} />
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe in error state', async () => {
    const { container } = render(
      <Textarea label="Description" error="Description is required" />
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders with placeholder', () => {
    render(<Textarea label="Notes" placeholder="Enter notes…" />);
    expect(screen.getByPlaceholderText('Enter notes…')).toBeInTheDocument();
  });

  it('defaults to 3 rows', () => {
    const { container } = render(<Textarea label="Notes" />);
    expect(container.querySelector('textarea')).toHaveAttribute('rows', '3');
  });

  it('respects custom rows prop', () => {
    const { container } = render(<Textarea label="Notes" rows={6} />);
    expect(container.querySelector('textarea')).toHaveAttribute('rows', '6');
  });

  it('calls onChange when text is typed', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Textarea label="Notes" onChange={onChange} />);
    await user.type(screen.getByRole('textbox'), 'Hello');
    expect(onChange).toHaveBeenCalled();
  });

  it('marks textarea aria-invalid when error is set', () => {
    render(<Textarea label="Notes" error="Too short" />);
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
  });
});

// ── ProgressBar ───────────────────────────────────────────────────────────────

describe('ProgressBar — RTL + axe (#1920)', () => {
  it('passes axe for mid-progress', async () => {
    const { container } = render(<ProgressBar progress={50} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe at 0%', async () => {
    const { container } = render(<ProgressBar progress={0} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe at 100% (funded state)', async () => {
    const { container } = render(<ProgressBar progress={100} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders role=progressbar', () => {
    render(<ProgressBar progress={65} />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('sets aria-valuenow correctly', () => {
    render(<ProgressBar progress={65} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '65');
  });

  it('sets aria-valuetext correctly', () => {
    render(<ProgressBar progress={65} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '65%');
  });

  it('shows label text by default', () => {
    render(<ProgressBar progress={42} />);
    expect(screen.getByText('42%')).toBeInTheDocument();
  });

  it('hides label when showLabel=false', () => {
    render(<ProgressBar progress={42} showLabel={false} />);
    expect(screen.queryByText('42%')).not.toBeInTheDocument();
  });

  it('clamps progress above 100', () => {
    render(<ProgressBar progress={150} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('clamps progress below 0', () => {
    render(<ProgressBar progress={-10} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('applies animated class when animated=true', () => {
    const { container } = render(<ProgressBar progress={50} animated />);
    expect(container.querySelector('.animate-shimmer')).toBeInTheDocument();
  });

  it.each(['indigo', 'green', 'blue', 'red'] as const)(
    'renders %s color variant without crashing',
    (color) => {
      render(<ProgressBar progress={50} color={color} />);
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    }
  );
});

// ── CampaignActions ───────────────────────────────────────────────────────────

describe('CampaignActions — RTL + axe (#1920)', () => {
  const baseProps = {
    campaignId: 'campaign-123',
    isOwner: false,
    isClosed: false,
    onDonate: vi.fn(),
  };

  it('passes axe for contributor view', async () => {
    const { container } = render(<CampaignActions {...baseProps} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe for owner view', async () => {
    const { container } = render(
      <CampaignActions {...baseProps} isOwner />
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('passes axe for closed campaign', async () => {
    const { container } = render(
      <CampaignActions {...baseProps} isClosed />
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('calls onDonate when Donate button is clicked', async () => {
    const user = userEvent.setup();
    const onDonate = vi.fn();
    render(<CampaignActions {...baseProps} onDonate={onDonate} />);
    const donateBtn = screen.getByRole('button', { name: /donate/i });
    await user.click(donateBtn);
    expect(onDonate).toHaveBeenCalled();
  });

  it('Donate button is disabled for closed campaigns', () => {
    render(<CampaignActions {...baseProps} isClosed />);
    const donateBtn = screen.queryByRole('button', { name: /donate/i });
    if (donateBtn) {
      expect(donateBtn).toBeDisabled();
    }
  });
});
