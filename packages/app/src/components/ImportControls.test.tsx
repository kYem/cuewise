import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  createDefaultProps,
  createInvalidImportValidation,
  createSettingsOnlyValidation,
  createValidationWithWarnings,
  createValidImportValidation,
  DEFAULT_IMPORT_OPTIONS,
} from './__fixtures__/import-controls.fixtures';
import { ImportControls } from './ImportControls';

describe('ImportControls', () => {
  it('should render file upload button when no validation', () => {
    render(<ImportControls {...createDefaultProps()} />);

    expect(screen.getByText('Import Data')).toBeInTheDocument();
    expect(screen.getByText('Select JSON file to import')).toBeInTheDocument();
  });

  it('should show validation success when valid file is selected', () => {
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();

    render(<ImportControls {...props} />);

    expect(screen.getByText('File validated successfully')).toBeInTheDocument();
    expect(screen.getByText(/Version 1.0.0/)).toBeInTheDocument();
  });

  it('should show validation error when invalid file is selected', () => {
    const props = createDefaultProps();
    props.importValidation = createInvalidImportValidation();

    render(<ImportControls {...props} />);

    expect(screen.getByText('Validation failed')).toBeInTheDocument();
    expect(screen.getByText(/Invalid JSON format/)).toBeInTheDocument();
  });

  it('should show warnings when present', () => {
    const props = createDefaultProps();
    props.importValidation = createValidationWithWarnings(['This is a warning']);

    render(<ImportControls {...props} />);

    expect(screen.getByText('Warnings')).toBeInTheDocument();
    expect(screen.getByText('This is a warning')).toBeInTheDocument();
  });

  it('offers each section the file holds with its count', () => {
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();

    render(<ImportControls {...props} />);

    expect(screen.getByText('Data to import:')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Import goals (1)' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Import custom quotes (1)' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Import pomodoro sessions (1)' })).toBeChecked();
  });

  it('leaves out sections the file does not hold', () => {
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();

    render(<ImportControls {...props} />);

    expect(screen.queryByRole('checkbox', { name: /Import reminders/ })).not.toBeInTheDocument();
  });

  it('says that importing settings replaces the current ones', () => {
    const props = createDefaultProps();
    props.importValidation = createSettingsOnlyValidation();

    render(<ImportControls {...props} />);

    expect(screen.getByRole('checkbox', { name: 'Import settings' })).toBeChecked();
    expect(screen.getByText(/Replaces your current settings/)).toBeInTheDocument();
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

    await user.click(screen.getByRole('checkbox', { name: /Import goals/ }));
    await user.click(screen.getByRole('checkbox', { name: /Import custom quotes/ }));
    await user.click(screen.getByRole('checkbox', { name: /Import pomodoro sessions/ }));

    expect(screen.getByText('Import Selected')).toBeDisabled();
  });

  it('should show "Importing..." text when import is in progress', () => {
    const props = createDefaultProps();
    props.importValidation = createValidImportValidation();
    props.isImporting = true;

    render(<ImportControls {...props} />);

    expect(screen.getByText('Importing...')).toBeInTheDocument();
  });

  it('should not show Import button when validation failed', () => {
    const props = createDefaultProps();
    props.importValidation = createInvalidImportValidation();

    render(<ImportControls {...props} />);

    expect(screen.queryByText('Import Selected')).not.toBeInTheDocument();
  });

  it('should show tip text', () => {
    render(<ImportControls {...createDefaultProps()} />);

    expect(screen.getByText(/Import a complete export/)).toBeInTheDocument();
  });
});
