/**
 * Shared UI kit — the approved SeeBuyGet design contract as components.
 *
 * Importing this module also pulls the component stylesheet, so a screen can never render
 * a half-styled control by forgetting a CSS import.
 */
import './ui.css';

export { Button, type ButtonProps, type ButtonVariant } from './Button';
export { Card, type CardProps } from './Card';
export { SkeletonCards } from './Skeleton';
export { Pill, type PillProps, type PillTone } from './Pill';
export { Checklist, type ChecklistProps } from './Checklist';
export { StepList, type StepListProps } from './StepList';
export { Sections, type SectionSpec } from './Sections';
export { CheckGate, type CheckGateItem, type CheckGateProps } from './CheckGate';
export { PhotoField, type PhotoFieldProps } from './PhotoField';
export { GlanceNumber, type GlanceNumberProps } from './GlanceNumber';
export { SwipeDeck, type SwipeDeckProps } from './SwipeDeck';
export { Sheet, type SheetProps } from './Sheet';
export { DocumentButton } from './DocumentButton';
export { PaperSheet, usePaper, fetchPaper, pageGot, labelGot, paperOfBlob, type Paper, type PaperGot, type PaperShare, type PaperState, type PaperLook } from './PaperSheet';
export { TopBar, type TopBarProps } from './TopBar';
export { BrandMark, type BrandMarkProps } from './BrandMark';
export { OutboxNote, type OutboxFix } from './OutboxNote';
export { ConnectivityNote } from './ConnectivityNote';
export { NeedsSignalNote } from './NeedsSignalNote';
export { BottomNav, type BottomNavProps, type NavItem } from './BottomNav';
export { ReadAloud, speak, stopSpeaking, isSpeechSupported, type ReadAloudProps } from './ReadAloud';
export { LanguageSwitcher } from './LanguageSwitcher';
export { ErrorNote, Note, RefusalNote, errorSentence, refusalSentence, type ErrorNoteProps, type NoteProps } from './ErrorNote';
export { TopUpCostNote } from './TopUpCostNote';
export { Explainer, ExplainerBlock, ExplainerReset } from './Explainer';
export { Icon, type IconName, type IconProps } from './Icon';
export { Info, type InfoProps } from './Info';
export { Abbr, Abbreviated } from './Abbr';
export { CallButton } from './CallButton';
export { HubReach } from './HubReach';
export { PaidDirectSheet } from './PaidDirectSheet';
export { OptionInfo, type OptionHelpItem, type OptionInfoProps } from './OptionInfo';
export { OptionPicker, type OptionPickerProps, type PickerOption } from './OptionPicker';
export { Choice, type ChoiceOption, type ChoiceProps } from './Choice';
export { NotificationBell, type NotificationBellProps } from './NotificationBell';
export { PushPrompt, type PushPromptProps } from './PushPrompt';
export { OpenInMaps, type OpenInMapsProps } from './OpenInMaps';
export { ShopDetailSheet, type ShopDetailSheetProps } from './ShopDetailSheet';
export { SearchInput, type SearchInputProps } from './SearchInput';
export { Stepper, type StepperProps } from './Stepper';
export { Pager, type PagerProps } from './Pager';
export { OlderRecords, type OlderRecordsProps } from './OlderRecords';
export { Listing, useListing, listingMatch, LISTING_PAGE, LISTING_SEARCH_FROM, ServerListing, useServerListing, useKept, useKeptStore, type Kept, type ServerAsk, type ServerPage, type ServerListingState, type ListingProps, type ListingState } from './Listing';
export { Checkbox, type CheckboxProps } from './Checkbox';
export { SelectionBar, type SelectionBarProps } from './SelectionBar';
export { Chip, type ChipProps } from './Chip';
export { AuthImage, type AuthImageProps } from './AuthImage';
export { MediaLibrary, type MediaLibraryProps } from './MediaLibrary';
export { BandScale, type BandScaleProps } from './BandScale';
export { CodeBoxes, type CodeBoxesProps } from './CodeBoxes';
export { CodeCard, type CodeCardProps } from './CodeCard';
export { PlaceMap, type PlaceMapLine, type PlaceMapPin, type PlaceMapProps } from './PlaceMap';
export { OsmCredit } from './OsmCredit';
export { PhoneField, type PhoneFieldProps } from './PhoneField';
export { WeightInput, readWeightUnit, weightIn, weightKg, type WeightInputProps, type WeightUnit } from './WeightField';
// 2026-12-21 — imported from './PlacePicker' itself: it opens the map sheet, whose stylesheet the front door does not carry.
export { PlaceView, PlaceWords, type PlaceViewProps, type PlaceWordsProps } from './PlaceView';
export { PlaceBox, type PlaceBoxProps } from './PlaceBox';
export { OpensRow, type OpensRowProps } from './OpensRow';
export { PastLink, type PastLinkProps } from './PastLink';
export { StaticMap, type StaticMapProps } from './StaticMap';
export { QrBlock, type QrBlockProps } from './QrBlock';
export { LiveBagTag, LIVE_TAG_EVERY_MS, LIVE_TAG_STALE_MS, type LiveBagTagProps, type LiveTag, type LiveTagRead } from './LiveBagTag';
export { BadgeHolder, BADGE_READ_WAIT_MS, passWhole, type BadgeHolderProps, type BadgeHolderShown, type BadgeIdCheck, type BadgeRead } from './BadgeHolder';
export { BadgePhotoShown, type BadgePhotoNow, type BadgePhotoRead } from './BadgePhotoShown';
export { Scanner, type ScannerProps } from './Scanner';
export { ScanField, type ScanFieldProps } from './ScanField';
export { FeedbackFlash } from './FeedbackFlash';
