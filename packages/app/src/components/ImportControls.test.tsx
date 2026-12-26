import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  createDefaultProps,
  createEmptyImportValidation,
  createInvalidImportValidation,
  createSettingsOnlyValidation,
  createValidationWithWarnings,
  createValidImportValidation,
  DEFAULT_IMPORT_OPTIONS,
} from './__fixtures__/import-controls.fixtures';
import { ImportControls } from './ImportControls';

describe('ImportControls', () => {
  it('offers to restore from a backup when no file is chosen', () => {
    render(<ImportControls {...createDefaultProps()} />);

    expect(screen.getByLabelText('Restore from Backup')).toHaveAttribute('type', 'file');
  });

  it('offers a different file once one is chosen', () => {
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();

    render(<ImportControls {...props} />);

    expect(screen.getByLabelText('Choose a Different File')).toHaveAttribute('type', 'file');
  });

  it('shows the action it is given beside the file picker', () => {
    render(
      <ImportControls {...createDefaultProps()}>
        <button type="button">Complete Export</button>
      </ImportControls>
    );

    expect(screen.getByRole('button', { name: 'Complete Export' })).toBeInTheDocument();
  });

  it('should show validation success when valid file is selected', () => {
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();

    render(<ImportControls {...props} />);

    expect(screen.getByRole('heading', { name: /^Backup from .*2026/ })).toBeInTheDocument();
    expect(screen.getByText(/Made with Cuewise 1\.0\.0/)).toBeInTheDocument();
  });

  it('should show validation error when invalid file is selected', () => {
    const props = createDefaultProps();
    props.importValidation = createInvalidImportValidation();

    render(<ImportControls {...props} />);

    expect(screen.getByText("This file can't be restored")).toBeInTheDocument();
    expect(screen.getByText(/Invalid JSON format/)).toBeInTheDocument();
  });

  it('should show warnings when present', () => {
    const props = createDefaultProps();
    props.importValidation = createValidationWithWarnings(['This is a warning']);

    render(<ImportControls {...props} />);

    expect(screen.getByText('1 warning')).toBeInTheDocument();
    expect(screen.getByText('This is a warning')).toBeInTheDocument();
  });

  it('previews only the first warnings of a long list', () => {
    const props = createDefaultProps();
    props.importValidation = createValidationWithWarnings(
      Array.from({ length: 12 }, (_, i) => `Warning ${i + 1}`)
    );

    render(<ImportControls {...props} />);

    expect(screen.getByText('12 warnings')).toBeInTheDocument();
    expect(screen.getByText('Warning 5')).toBeInTheDocument();
    expect(screen.queryByText('Warning 6')).not.toBeInTheDocument();
    expect(screen.getByText('+ 7 more')).toBeInTheDocument();
  });

  it('says so when a valid file holds nothing to import', () => {
    const props = createDefaultProps();
    props.importValidation = createEmptyImportValidation();

    render(<ImportControls {...props} />);

    expect(screen.getByRole('heading', { name: 'Nothing to Restore' })).toBeInTheDocument();
    expect(screen.queryByText('Import Selected')).not.toBeInTheDocument();
  });

  it('offers each section the file holds with its count', () => {
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();

    render(<ImportControls {...props} />);

    expect(screen.getByRole('checkbox', { name: 'Goals 1' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Custom quotes 1' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Pomodoro sessions 1' })).toBeChecked();
  });

  it('leaves out sections the file does not hold', () => {
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();

    render(<ImportControls {...props} />);

    expect(screen.queryByRole('checkbox', { name: /Reminders/ })).not.toBeInTheDocument();
  });

  it('says that importing settings replaces the current ones', () => {
    const props = createDefaultProps();
    props.importValidation = createSettingsOnlyValidation();

    render(<ImportControls {...props} />);

    expect(screen.getByRole('checkbox', { name: /^Settings/ })).toBeChecked();
    expect(
      screen.getByText('Replaces your current settings. A note you already have is kept.')
    ).toBeInTheDocument();
  });

  it('should call onClearValidation when Cancel is clicked', async () => {
    const user = userEvent.setup();
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();

    render(<ImportControls {...props} />);

    await user.click(screen.getByText('Cancel'));

    expect(props.onClearValidation).toHaveBeenCalledTimes(1);
  });

  it('should call onExecuteImport with correct options when Import is clicked', async () => {
    const user = userEvent.setup();
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();

    render(<ImportControls {...props} />);

    await user.click(screen.getByText('Import Selected'));

    expect(props.onExecuteImport).toHaveBeenCalledWith(DEFAULT_IMPORT_OPTIONS);
  });

  it('should disable Import button when no options are selected', async () => {
    const user = userEvent.setup();
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();

    render(<ImportControls {...props} />);

    await user.click(screen.getByRole('checkbox', { name: /^Goals/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Custom quotes/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Pomodoro sessions/ }));

    expect(screen.getByText('Import Selected')).toBeDisabled();
  });

  it('should show "Importing..." text when import is in progress', () => {
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();
    props.isImporting = true;

    render(<ImportControls {...props} />);

    expect(screen.getByText('Importing...')).toBeInTheDocument();
  });

  it('locks the section choices while importing', () => {
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();
    props.isImporting = true;

    render(<ImportControls {...props} />);

    expect(screen.getByRole('checkbox', { name: 'Goals 1' })).toBeDisabled();
  });

  it('should not show Import button when validation failed', () => {
    const props = createDefaultProps();
    props.importValidation = createInvalidImportValidation();

    render(<ImportControls {...props} />);

    expect(screen.queryByText('Import Selected')).not.toBeInTheDocument();
  });
});
