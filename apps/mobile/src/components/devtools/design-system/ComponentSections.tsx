import React, { useState } from 'react';
import { View } from 'react-native';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  CircularProgress,
  ComingSoonBanner,
  ConfirmationDialog,
  Divider,
  EmptyState,
  ErrorMessage,
  Input,
  LoadingButton,
  LoadingSpinner,
  Modal,
  NotificationBadge,
  ProgressBar,
  Select,
  Skeleton,
  SkeletonAvatar,
  SkeletonText,
  Spinner,
  Text,
  AccessibleStatusIndicator,
  AnimatedCard,
  AdminLoadingCard,
  GroupPlaceholderImage,
} from '@/components/ui';
import { CountryCodePicker } from '@/components/ui/CountryCodePicker';
import { OtpInput } from '@/components/ui/OtpInput';
import { SimplePieChart } from '@/components/ui/SimplePieChart';
import { useTheme } from '@/theme/provider/useTheme';
import { ShowcaseItem, ShowcaseRow, ShowcaseSection } from './ShowcaseSection';

const noop = () => {};

const BUTTON_VARIANTS = [
  'primary',
  'secondary',
  'success',
  'warning',
  'error',
  'danger',
  'info',
  'ghost',
  'outline',
] as const;
const SIZES = ['small', 'medium', 'large'] as const;

// These still read the old static theme (src/utils/theme), so they don't
// change with the light/dark toggle. Shown so the gap is visible.
const STATIC_THEME_NOTE =
  "Uses the old static theme, so it doesn't follow the light/dark toggle yet.";

export function ButtonSection() {
  return (
    <ShowcaseSection
      title="Button"
      note="Press and hold any button to see its pressed state."
    >
      <ShowcaseRow>
        {BUTTON_VARIANTS.map((variant) => (
          <Button
            key={variant}
            title={variant}
            variant={variant}
            onPress={noop}
          />
        ))}
      </ShowcaseRow>
      <ShowcaseItem label="Sizes">
        <ShowcaseRow>
          {SIZES.map((size) => (
            <Button key={size} title={size} size={size} onPress={noop} />
          ))}
        </ShowcaseRow>
      </ShowcaseItem>
      <ShowcaseItem label="Disabled">
        <ShowcaseRow>
          <Button title="Primary" disabled onPress={noop} />
          <Button title="Outline" variant="outline" disabled onPress={noop} />
        </ShowcaseRow>
      </ShowcaseItem>
      <ShowcaseItem label="Loading">
        <ShowcaseRow>
          <Button title="Primary" loading onPress={noop} />
          <Button
            title="Secondary"
            variant="secondary"
            loading
            onPress={noop}
          />
        </ShowcaseRow>
      </ShowcaseItem>
      <ShowcaseItem label="Full width">
        <Button title="Request to join" fullWidth onPress={noop} />
      </ShowcaseItem>
      <ShowcaseItem label="LoadingButton">
        <ShowcaseRow>
          <LoadingButton title="Primary" onPress={noop} />
          <LoadingButton title="Secondary" variant="secondary" onPress={noop} />
          <LoadingButton title="Outline" variant="outline" onPress={noop} />
          <LoadingButton title="Loading" loading onPress={noop} />
          <LoadingButton title="Disabled" disabled onPress={noop} />
        </ShowcaseRow>
      </ShowcaseItem>
    </ShowcaseSection>
  );
}

export function InputSection() {
  const [text, setText] = useState('');
  const [otp, setOtp] = useState('12');
  const [country, setCountry] = useState('+44');
  const [selected, setSelected] = useState<string | number>('');
  const options = [
    { label: 'Option one', value: 'one' },
    { label: 'Option two', value: 'two' },
  ];
  return (
    <ShowcaseSection title="Inputs">
      <Input
        label="Default"
        placeholder="Type here"
        value={text}
        onChangeText={setText}
      />
      <Input label="Filled" variant="filled" placeholder="Type here" />
      <Input label="Outlined" variant="outlined" placeholder="Type here" />
      <Input
        label="Required, with helper text"
        required
        helperText="Helper text explains the field."
        placeholder="Type here"
      />
      <Input label="Error" value="Not valid" error="This field has an error." />
      <Input
        label="Success"
        value="Looks good"
        validationState="success"
        successMessage="Saved."
      />
      <Input label="Warning" value="Check this" validationState="warning" />
      <Input label="Disabled" value="Can't edit" editable={false} />
      <Input
        label="Character count"
        showCharacterCount
        maxLength={40}
        value="Some text"
      />
      <ShowcaseItem label="Sizes">
        {SIZES.map((size) => (
          <Input key={size} size={size} placeholder={size} />
        ))}
      </ShowcaseItem>
      <ShowcaseItem label="Select">
        <Select
          label="Default"
          options={options}
          value={selected}
          onSelect={(option) => setSelected(option.value)}
          placeholder="Choose one"
        />
        <Select
          label="Error"
          options={options}
          onSelect={noop}
          error="Choose an option."
        />
        <Select label="Disabled" options={options} onSelect={noop} disabled />
        <Text variant="caption" color="tertiary">
          {STATIC_THEME_NOTE}
        </Text>
      </ShowcaseItem>
      <ShowcaseItem label="OtpInput">
        <OtpInput value={otp} onChange={setOtp} />
      </ShowcaseItem>
      <ShowcaseItem label="CountryCodePicker">
        <CountryCodePicker value={country} onChange={setCountry} />
      </ShowcaseItem>
    </ShowcaseSection>
  );
}

export function SelectionSection() {
  const [checked, setChecked] = useState(true);
  return (
    <ShowcaseSection title="Checkbox" note={STATIC_THEME_NOTE}>
      <Checkbox
        checked={checked}
        onPress={() => setChecked((c) => !c)}
        label="Tap to toggle"
      />
      <Checkbox checked={false} onPress={noop} label="Unchecked" />
      <Checkbox checked onPress={noop} checkedIcon="x" label="Checked (x)" />
      <Checkbox checked disabled onPress={noop} label="Disabled" />
      <ShowcaseRow>
        {SIZES.map((size) => (
          <Checkbox
            key={size}
            checked
            size={size}
            onPress={noop}
            label={size}
          />
        ))}
      </ShowcaseRow>
    </ShowcaseSection>
  );
}

export function CardSection() {
  const variants = [
    'default',
    'outlined',
    'elevated',
    'filled',
    'ghost',
  ] as const;
  return (
    <ShowcaseSection title="Card">
      {variants.map((variant) => (
        <Card key={variant} variant={variant}>
          <Text>{variant}</Text>
        </Card>
      ))}
      <Card variant="elevated" interactive onPress={noop}>
        <Text>Interactive: press me</Text>
      </Card>
      <Card variant="outlined" interactive disabled onPress={noop}>
        <Text>Interactive, disabled</Text>
      </Card>
      <AnimatedCard variant="elevated" onPress={noop}>
        <Text>AnimatedCard: press me</Text>
      </AnimatedCard>
    </ShowcaseSection>
  );
}

export function BadgeSection() {
  const variants = [
    'default',
    'primary',
    'secondary',
    'success',
    'warning',
    'error',
  ] as const;
  const statuses = [
    'pending',
    'approved',
    'denied',
    'closed',
    'active',
    'inactive',
  ] as const;
  return (
    <ShowcaseSection title="Badges and status">
      <ShowcaseItem label={`Badge. ${STATIC_THEME_NOTE}`}>
        <ShowcaseRow>
          {variants.map((variant) => (
            <Badge key={variant} variant={variant}>
              {variant}
            </Badge>
          ))}
        </ShowcaseRow>
        <ShowcaseRow>
          {SIZES.map((size) => (
            <Badge key={size} size={size} variant="primary">
              {size}
            </Badge>
          ))}
        </ShowcaseRow>
      </ShowcaseItem>
      <ShowcaseItem label="NotificationBadge (3, and 120 over the max)">
        <ShowcaseRow>
          <NotificationBadge count={3} />
          <NotificationBadge count={120} maxCount={99} />
        </ShowcaseRow>
      </ShowcaseItem>
      <ShowcaseItem label="AccessibleStatusIndicator">
        {statuses.map((status) => (
          <AccessibleStatusIndicator
            key={status}
            status={status}
            itemName="Request"
          />
        ))}
      </ShowcaseItem>
    </ShowcaseSection>
  );
}

export function AvatarSection() {
  const { theme } = useTheme();
  return (
    <ShowcaseSection title="Avatar and images">
      <ShowcaseRow>
        <Avatar size={theme.spacing[8]} name="Alex Admin" />
        <Avatar size={theme.spacing[12]} name="Lee Leader" />
        <Avatar
          size={theme.spacing[16]}
          name="Sam Member"
          showEditIcon
          onPress={noop}
        />
        <Avatar size={theme.spacing[12]} />
      </ShowcaseRow>
      <ShowcaseItem label="GroupPlaceholderImage">
        <ShowcaseRow>
          {(['service', 'church', 'outside'] as const).map((category) => (
            <GroupPlaceholderImage
              key={category}
              category={category}
              style={{ width: theme.spacing[24], height: theme.spacing[16] }}
            />
          ))}
        </ShowcaseRow>
      </ShowcaseItem>
    </ShowcaseSection>
  );
}

export function FeedbackSection() {
  const { theme } = useTheme();
  return (
    <ShowcaseSection title="Loading and feedback">
      <ShowcaseItem label="LoadingSpinner">
        <ShowcaseRow>
          {SIZES.map((size) => (
            <LoadingSpinner key={size} size={size} />
          ))}
        </ShowcaseRow>
        <LoadingSpinner message="Loading groups…" />
      </ShowcaseItem>
      <ShowcaseItem label="Spinner">
        <ShowcaseRow>
          {SIZES.map((size) => (
            <Spinner key={size} size={size} />
          ))}
        </ShowcaseRow>
      </ShowcaseItem>
      <ShowcaseItem label="Skeleton">
        <Skeleton width="100%" height={theme.spacing[4]} />
        <SkeletonText />
        <SkeletonAvatar />
      </ShowcaseItem>
      <ShowcaseItem label="ProgressBar and CircularProgress (40%)">
        <ProgressBar progress={0.4} />
        <CircularProgress progress={0.4} />
      </ShowcaseItem>
      <ShowcaseItem label="AdminLoadingCard">
        <AdminLoadingCard
          title="Saving changes"
          message="This can take a moment."
          showProgress
          progress={0.6}
        />
      </ShowcaseItem>
      <ShowcaseItem label="ErrorMessage">
        <ErrorMessage error="Something went wrong." />
        <ErrorMessage
          error="Couldn't load. Try again."
          showRetry
          onRetry={noop}
        />
      </ShowcaseItem>
      <ShowcaseItem label="EmptyState">
        <EmptyState
          title="No groups yet"
          message="Groups you join will show here."
          action={<Button title="Find a group" onPress={noop} />}
        />
      </ShowcaseItem>
      <ShowcaseItem label="ComingSoonBanner">
        <ComingSoonBanner />
      </ShowcaseItem>
    </ShowcaseSection>
  );
}

export function LayoutSection() {
  return (
    <ShowcaseSection title="Divider" note={STATIC_THEME_NOTE}>
      <Divider />
      <Divider variant="dashed" />
      <Divider label="or" />
    </ShowcaseSection>
  );
}

export function ChartSection() {
  const { theme } = useTheme();
  return (
    <ShowcaseSection title="SimplePieChart" note="Sample values only.">
      <SimplePieChart
        title="Sample"
        segments={[
          { label: 'One', value: 5, color: theme.colors.primary[500] },
          { label: 'Two', value: 3, color: theme.colors.secondary[500] },
          { label: 'Three', value: 2, color: theme.colors.info[500] },
        ]}
      />
    </ShowcaseSection>
  );
}

export function OverlaySection() {
  const [modal, setModal] = useState<null | 'centered' | 'bottom-sheet'>(null);
  const [dialog, setDialog] = useState<null | 'default' | 'destructive'>(null);
  return (
    <ShowcaseSection title="Modal and ConfirmationDialog">
      <ShowcaseRow>
        <Button
          title="Modal"
          variant="outline"
          onPress={() => setModal('centered')}
        />
        <Button
          title="Bottom sheet"
          variant="outline"
          onPress={() => setModal('bottom-sheet')}
        />
        <Button
          title="Dialog"
          variant="outline"
          onPress={() => setDialog('default')}
        />
        <Button
          title="Destructive dialog"
          variant="outline"
          onPress={() => setDialog('destructive')}
        />
      </ShowcaseRow>
      <Modal
        isVisible={modal !== null}
        onClose={() => setModal(null)}
        variant={modal ?? 'centered'}
        title="Modal title"
      >
        <View>
          <Text>Modal body text.</Text>
        </View>
      </Modal>
      <ConfirmationDialog
        visible={dialog !== null}
        title={dialog === 'destructive' ? 'Remove member?' : 'Approve request?'}
        message="This is a sample dialog."
        confirmText={dialog === 'destructive' ? 'Remove member' : 'Approve'}
        isDestructive={dialog === 'destructive'}
        onConfirm={() => setDialog(null)}
        onCancel={() => setDialog(null)}
      />
    </ShowcaseSection>
  );
}

/** Components in src/components/ui/ that aren't shown, and why. */
export const NOT_SHOWN: [string, string][] = [
  ['Portal, Overlay, Backdrop', 'Building blocks of Modal (shown above).'],
  ['Form, FormField', 'Validation logic; the inputs are shown above.'],
  ['RoleBasedRender', 'Shows or hides children by role; nothing to see.'],
  ['AdminErrorBoundary', 'Only renders when a screen crashes.'],
  ['OptimizedImage', 'Needs a real image URL.'],
  ['OfflineBanner', 'Only shows when the phone is offline.'],
  ['NotificationItem, NotificationsPanel', 'Need real notification data.'],
  ['AppVersionInfo, LegalLinks', 'Shown at the bottom of the Profile tab.'],
];

export function NotShownSection() {
  const { theme } = useTheme();
  return (
    <ShowcaseSection title="Not shown here">
      {NOT_SHOWN.map(([name, why]) => (
        <View key={name} style={{ gap: theme.spacing[0.5] }}>
          <Text variant="label">{name}</Text>
          <Text variant="bodySmall" color="secondary">
            {why}
          </Text>
        </View>
      ))}
    </ShowcaseSection>
  );
}
