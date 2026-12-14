import React from 'react';
import { t } from '@lingui/macro';
import type { ContactDetails } from '@/shared/domain/contactSuggestions';
import type { TeamAddForm } from '@/features/projects/hooks/useTeamAddForm';
import { PersonSuggestField } from './PersonSuggestField';

interface TeamAddFieldsProps {
  form: TeamAddForm;
  people?: readonly ContactDetails[];
  mobile?: boolean;
  className?: string;
}

/** The workspace picker owns the identity of a Motio member. Only external
 * contacts can reuse details from previously entered people. */
export const TeamAddFields: React.FC<TeamAddFieldsProps> = ({ form, people, mobile, className }) => {
  const external = form.addKind === 'external';
  const fieldProps = { people: external ? people : undefined, mobile, className };

  const contactMethods = external && (
    <>
      <PersonSuggestField
        {...fieldProps}
        field="email"
        type="email"
        openAbove
        placeholder="Email"
        value={form.addExternalEmail}
        onChange={form.setAddExternalEmail}
      />
      <PersonSuggestField
        {...fieldProps}
        field="phone"
        type="tel"
        openAbove
        placeholder={t`Phone`}
        value={form.addExternalPhone}
        onChange={form.setAddExternalPhone}
      />
    </>
  );

  return (
    <>
      {external && (
        <>
          <PersonSuggestField
            {...fieldProps}
            placeholder={t`Full name`}
            value={form.addExternalName}
            onChange={form.setAddExternalName}
            field="name"
            onPick={form.fillExternalFromPerson}
            autoFocus
          />
          <PersonSuggestField
            {...fieldProps}
            placeholder={t`Company`}
            value={form.addExternalCompany}
            onChange={form.setAddExternalCompany}
            field="company"
          />
        </>
      )}
      {mobile && contactMethods}
      <PersonSuggestField
        {...fieldProps}
        placeholder={t`Role / job title`}
        value={form.addRole}
        onChange={form.setAddRole}
        field="role"
      />
      <PersonSuggestField
        {...fieldProps}
        placeholder={t`Company / contractor`}
        value={form.addTag}
        onChange={form.setAddTag}
        field="tag"
        openAbove
      />
      {!mobile && contactMethods}
    </>
  );
};
