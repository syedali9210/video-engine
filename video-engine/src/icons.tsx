// The app's icons: one set everywhere, Hugeicons (stroke, rounded corners), drawn on a 24 grid at 1.5 px, 2 px for
// weight="bold". Each keeps the name the app has always called it by (Phosphor's), so a screen imports what it means and
// the whole app changes set here. The few marks that read as solids (play, pause, skip, a sparkle) fill when a screen
// asks for weight="fill"; anything else drawn "fill" is drawn bold. `AiChat` is the assistant's own mark.
import { forwardRef, type ComponentType, type SVGProps } from "react"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import {
  PenTool03Icon,
  LayerMask01Icon,
  LockIcon,
  SquareUnlock02Icon,
  VideoReplayIcon,
  PlaySquareIcon,
  EraserIcon,
  CursorTextIcon,
  Clock01Icon,
  HashIcon,
  SparkleIcon,
  Add01Icon,
  AiChat02Icon,
  Album02Icon,
  Alert02Icon,
  AlertCircleIcon,
  AppleIcon,
  ArrowDataTransferHorizontalIcon,
  ArrowDown01Icon,
  ArrowDown02Icon,
  ArrowExpand01Icon,
  ArrowLeft01Icon,
  ArrowLeft02Icon,
  ArrowRight01Icon,
  ArrowRight02Icon,
  ArrowShrink02Icon,
  ArrowShrinkIcon,
  ArrowTurnBackwardIcon,
  ArrowTurnForwardIcon,
  ArrowUp01Icon,
  ArrowUp02Icon,
  BlendIcon,
  BookOpen01Icon,
  Bookmark01Icon,
  Brain02Icon,
  BubbleChatIcon,
  Cancel01Icon,
  CenterFocusIcon,
  ChartLineData01Icon,
  Chatting01Icon,
  CheckListIcon,
  CheckmarkCircle02Icon,
  CircleIcon,
  ClapperboardIcon,
  ClipboardIcon,
  CloudOffIcon,
  ColorPickerIcon,
  ColorsIcon,
  Compass01Icon,
  ComputerTerminal01Icon,
  Copy01Icon,
  Copy02Icon,
  CreditCardIcon,
  CornerDownLeftIcon,
  CubeIcon,
  Cursor01Icon,
  CursorPointer01Icon,
  DashboardSpeed01Icon,
  Delete02Icon,
  Download01Icon,
  DragDropVerticalIcon,
  FileScriptIcon,
  FileZipIcon,
  Film01Icon,
  Film02Icon,
  FlashIcon,
  Folder01Icon,
  FullScreenIcon,
  Globe02Icon,
  GridViewIcon,
  HandIcon,
  HelpCircleIcon,
  HistoryIcon,
  Home09Icon,
  HourglassIcon,
  Idea01Icon,
  Image01Icon,
  InboxIcon,
  InformationCircleIcon,
  Key01Icon,
  KeyboardIcon,
  LaptopIcon,
  Layers01Icon,
  Layout01Icon,
  LayoutTwoRowIcon,
  LineIcon,
  LineSquiggleIcon,
  LinkSquare02Icon,
  MagicWand01Icon,
  Message01Icon,
  Mic01Icon,
  MinusSignIcon,
  MonitorIcon,
  MonitorSmartphoneIcon,
  Moon02Icon,
  MoreHorizontalIcon,
  NextIcon,
  Notification01Icon,
  PackageIcon,
  PaintBoardIcon,
  PaintBrush02Icon,
  PaintBucketIcon,
  PartyIcon,
  PauseIcon,
  PencilEdit01Icon,
  PencilEdit02Icon,
  PlayIcon,
  PlugSocketIcon,
  PreviousIcon,
  QuoteDownIcon,
  Redo02Icon,
  RefreshIcon,
  Robot01Icon,
  Route01Icon,
  Scissor01Icon,
  Search01Icon,
  Settings02Icon,
  Shapes01Icon,
  ShuffleIcon,
  SidebarLeftIcon,
  SlidersHorizontalIcon,
  SmartPhone01Icon,
  SparklesIcon,
  SpoonAndForkIcon,
  SquareIcon,
  Sun03Icon,
  SwatchIcon,
  Tablet01Icon,
  Target02Icon,
  TestTube01Icon,
  TextAlignCenterIcon,
  TextAlignLeftIcon,
  TextAlignRightIcon,
  TextBoldIcon,
  TextFontIcon,
  TextItalicIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  Tick02Icon,
  Timer01Icon,
  UnavailableIcon,
  Undo02Icon,
  UnfoldMoreIcon,
  Unlink01Icon,
  Upload01Icon,
  ViewIcon,
  ViewOffSlashIcon,
  Wrench01Icon,
  AiMagicIcon,
  ApertureIcon,
  ArrowExpandDiagonal01Icon,
  ArrowMoveUpRightIcon,
  BlurIcon,
  CellsIcon,
  ContrastIcon,
  FocusIcon,
  ImageAdd01Icon,
  Link01Icon,
  Logout01Icon,
  PrismIcon,
  RainbowIcon,
  RepeatIcon,
  StrokeCenterIcon,
  Sun01Icon,
  Sun02Icon,
  TextColorIcon,
  TextIcon,
  TransparencyIcon,
  Video01Icon,
  FolderAddIcon,
  FileEditIcon,
  FolderOpenIcon,
  ClaudeIcon,
  ChatGptIcon,
  GoogleGeminiIcon,
  Router01Icon,
  FolderCodeIcon,
  SortByDown02Icon,
  SortByUp02Icon,
  UserCircleIcon,
  ComputerIcon,
} from "@hugeicons/core-free-icons"

export type IconWeight = "thin" | "light" | "regular" | "bold" | "fill" | "duotone"
export type IconProps = Omit<SVGProps<SVGSVGElement>, "ref" | "strokeWidth"> & { strokeWidth?: number; size?: number | string; weight?: IconWeight; color?: string; mirrored?: boolean; alt?: string }
export type Icon = ComponentType<IconProps>

const solid = (d: IconSvgElement): IconSvgElement => d.map(([tag, a]) => [tag, { ...a, fill: "currentColor" }] as const)
const STROKE: Record<IconWeight, number> = { thin: 1.25, light: 1.25, regular: 1.5, duotone: 1.5, bold: 2, fill: 2 }

function icon(name: string, d: IconSvgElement, fills = false) {
  const full = fills ? solid(d) : d
  const C = forwardRef<SVGSVGElement, IconProps>(function Glyph({ size = "1em", weight = "regular", strokeWidth, mirrored, alt, style, ...rest }, ref) {
    const fill = weight === "fill" && fills
    return <HugeiconsIcon ref={ref} icon={fill ? full : d} size={size} strokeWidth={strokeWidth ?? (fill ? 1.5 : STROKE[weight])} aria-label={alt} style={mirrored ? { ...style, transform: "scaleX(-1)" } : style} {...rest} />
  })
  C.displayName = name
  return C
}

export const X = icon("X", Cancel01Icon)
export const WarningCircle = icon("WarningCircle", AlertCircleIcon)
export const Check = icon("Check", Tick02Icon)
export const ArrowsClockwise = icon("ArrowsClockwise", RefreshIcon)
export const Play = icon("Play", PlayIcon, true)
export const Plus = icon("Plus", Add01Icon)
export const UploadSimple = icon("UploadSimple", Upload01Icon)
export const Trash = icon("Trash", Delete02Icon)
export const Sparkle = icon("Sparkle", SparklesIcon, true)
export const FilmSlate = icon("FilmSlate", ClapperboardIcon)
export const MagnifyingGlass = icon("MagnifyingGlass", Search01Icon)
export const FilmStrip = icon("FilmStrip", Film01Icon)
export const Pause = icon("Pause", PauseIcon, true)
export const Lightbulb = icon("Lightbulb", Idea01Icon)
export const DownloadSimple = icon("DownloadSimple", Download01Icon)
export const ArrowUp = icon("ArrowUp", ArrowUp02Icon)
export const ArrowSquareOut = icon("ArrowSquareOut", LinkSquare02Icon)
export const Wrench = icon("Wrench", Wrench01Icon)
export const Tray = icon("Tray", InboxIcon)
export const PaintBrush = icon("PaintBrush", PaintBrush02Icon)
export const MagicWand = icon("MagicWand", MagicWand01Icon)
export const ImageSquare = icon("ImageSquare", Image01Icon)
export const Copy = icon("Copy", Copy01Icon)
export const CaretRight = icon("CaretRight", ArrowRight01Icon)
export const BookOpen = icon("BookOpen", BookOpen01Icon)
export const ArrowLeft = icon("ArrowLeft", ArrowLeft02Icon)
export const ArrowDown = icon("ArrowDown", ArrowDown02Icon)
export const ArrowCounterClockwise = icon("ArrowCounterClockwise", Undo02Icon)
export const SlidersHorizontal = icon("SlidersHorizontal", SlidersHorizontalIcon)
export const FilmReel = icon("FilmReel", Film02Icon)
export const EyeSlash = icon("EyeSlash", ViewOffSlashIcon)
export const Eye = icon("Eye", ViewIcon)
export const DeviceMobile = icon("DeviceMobile", SmartPhone01Icon)
export const CopySimple = icon("CopySimple", Copy02Icon)
export const ClockCounterClockwise = icon("ClockCounterClockwise", HistoryIcon)
export const CaretUpDown = icon("CaretUpDown", UnfoldMoreIcon)
export const CaretDown = icon("CaretDown", ArrowDown01Icon)
export const TextT = icon("TextT", TextFontIcon)
export const SquaresFour = icon("SquaresFour", GridViewIcon)
export const Square = icon("Square", SquareIcon, true)
export const Scissors = icon("Scissors", Scissor01Icon)
export const PencilSimpleLine = icon("PencilSimpleLine", PencilEdit02Icon)
export const PaintBucket = icon("PaintBucket", PaintBucketIcon)
export const Package = icon("Package", PackageIcon)
export const ListChecks = icon("ListChecks", CheckListIcon)
export const Lightning = icon("Lightning", FlashIcon)
export const Info = icon("Info", InformationCircleIcon)
export const Image = icon("Image", Image01Icon)
export const House = icon("House", Home09Icon)
export const GearSix = icon("GearSix", Settings02Icon)
export const Gear = icon("Gear", Settings02Icon)
export const FrameCorners = icon("FrameCorners", CenterFocusIcon)
export const Flask = icon("Flask", TestTube01Icon)
export const Eyedropper = icon("Eyedropper", ColorPickerIcon)
export const DotsThree = icon("DotsThree", MoreHorizontalIcon)
export const Cursor = icon("Cursor", Cursor01Icon)
export const Cube = icon("Cube", CubeIcon)
export const CornersOut = icon("CornersOut", FullScreenIcon)
export const Circle = icon("Circle", CircleIcon, true)
export const ChatCircleText = icon("ChatCircleText", BubbleChatIcon)
export const ChatCircle = icon("ChatCircle", Message01Icon)
export const ChartLineUp = icon("ChartLineUp", ChartLineData01Icon)
export const CaretUp = icon("CaretUp", ArrowUp01Icon)
export const ArrowsLeftRight = icon("ArrowsLeftRight", ArrowDataTransferHorizontalIcon)
export const ArrowRight = icon("ArrowRight", ArrowRight02Icon)
export const ArrowClockwise = icon("ArrowClockwise", Redo02Icon)
export const Warning = icon("Warning", Alert02Icon)
export const Timer = icon("Timer", Timer01Icon)
export const ThumbsUp = icon("ThumbsUp", ThumbsUpIcon)
export const ThumbsDown = icon("ThumbsDown", ThumbsDownIcon)
export const TextItalic = icon("TextItalic", TextItalicIcon)
export const TextB = icon("TextB", TextBoldIcon)
export const TextAlignRight = icon("TextAlignRight", TextAlignRightIcon)
export const TextAlignLeft = icon("TextAlignLeft", TextAlignLeftIcon)
export const TextAlignCenter = icon("TextAlignCenter", TextAlignCenterIcon)
export const Terminal = icon("Terminal", ComputerTerminal01Icon)
export const Swatches = icon("Swatches", SwatchIcon)
export const Sun = icon("Sun", Sun03Icon)
export const Stack = icon("Stack", Layers01Icon)
export const SkipForward = icon("SkipForward", NextIcon, true)
export const SkipBack = icon("SkipBack", PreviousIcon, true)
export const SidebarSimple = icon("SidebarSimple", SidebarLeftIcon)
export const Shuffle = icon("Shuffle", ShuffleIcon)
export const Shapes = icon("Shapes", Shapes01Icon)
export const Rows = icon("Rows", LayoutTwoRowIcon)
export const Quotes = icon("Quotes", QuoteDownIcon)
export const Question = icon("Question", HelpCircleIcon)
export const Prohibit = icon("Prohibit", UnavailableIcon)
export const PlugsConnected = icon("PlugsConnected", PlugSocketIcon)
export const Path = icon("Path", Route01Icon)
export const Palette = icon("Palette", PaintBoardIcon)
export const Moon = icon("Moon", Moon02Icon)
export const Minus = icon("Minus", MinusSignIcon)
export const Microphone = icon("Microphone", Mic01Icon)
export const LinkBreak = icon("LinkBreak", Unlink01Icon)
export const LineSegment = icon("LineSegment", LineIcon)
export const Laptop = icon("Laptop", LaptopIcon)
export const Keyboard = icon("Keyboard", KeyboardIcon)
export const Key = icon("Key", Key01Icon)
export const Images = icon("Images", Album02Icon)
export const Hourglass = icon("Hourglass", HourglassIcon)
export const Gradient = icon("Gradient", ColorsIcon)
export const Globe = icon("Globe", Globe02Icon)
export const Gauge = icon("Gauge", DashboardSpeed01Icon)
export const FolderSimple = icon("FolderSimple", Folder01Icon)
export const FileZip = icon("FileZip", FileZipIcon)
export const FileCode = icon("FileCode", FileScriptIcon)
export const DotsSixVertical = icon("DotsSixVertical", DragDropVerticalIcon)
export const DeviceTablet = icon("DeviceTablet", Tablet01Icon)
export const CursorClick = icon("CursorClick", CursorPointer01Icon)
export const Crosshair = icon("Crosshair", Target02Icon)
export const CornersIn = icon("CornersIn", ArrowShrinkIcon)
export const Compass = icon("Compass", Compass01Icon)
export const CloudSlash = icon("CloudSlash", CloudOffIcon)
export const ClipboardText = icon("ClipboardText", ClipboardIcon)
export const CheckCircle = icon("CheckCircle", CheckmarkCircle02Icon)
export const CaretLeft = icon("CaretLeft", ArrowLeft01Icon)
export const Brain = icon("Brain", Brain02Icon)
export const BookmarkSimple = icon("BookmarkSimple", Bookmark01Icon)
export const Bell = icon("Bell", Notification01Icon)
export const ArrowsOutSimple = icon("ArrowsOutSimple", ArrowExpand01Icon)
export const ArrowsInSimple = icon("ArrowsInSimple", ArrowShrink02Icon)
export const ArrowArcRight = icon("ArrowArcRight", ArrowTurnForwardIcon)
export const ArrowArcLeft = icon("ArrowArcLeft", ArrowTurnBackwardIcon)
export const AppleLogo = icon("AppleLogo", AppleIcon, true)
export const CubeTransparent = icon("CubeTransparent", CubeIcon)
export const Devices = icon("Devices", MonitorSmartphoneIcon)
export const Hand = icon("Hand", HandIcon)
export const Monitor = icon("Monitor", MonitorIcon)
export const PencilSimple = icon("PencilSimple", PencilEdit01Icon)
export const Scribble = icon("Scribble", LineSquiggleIcon)
export const ChatsCircle = icon("ChatsCircle", Chatting01Icon)
export const CirclesThree = icon("CirclesThree", BlendIcon)
export const Confetti = icon("Confetti", PartyIcon)
export const CreditCard = icon("CreditCard", CreditCardIcon)
export const ForkKnife = icon("ForkKnife", SpoonAndForkIcon)
export const Layout = icon("Layout", Layout01Icon)
export const Robot = icon("Robot", Robot01Icon)
export const AiChat = icon("AiChat", AiChat02Icon)
export const CornerDownLeft = icon("CornerDownLeft", CornerDownLeftIcon)

// the canvas's effects and its dock (src/board): one glyph per effect, the way an effects menu shows them
export const AiMagic = icon("AiMagic", AiMagicIcon)
export const Aperture = icon("Aperture", ApertureIcon)
export const Blur = icon("Blur", BlurIcon)
export const Brightness = icon("Brightness", Sun01Icon)
export const Contrast = icon("Contrast", ContrastIcon)
export const Drift = icon("Drift", ArrowMoveUpRightIcon)
export const Exit = icon("Exit", Logout01Icon)
export const Focus = icon("Focus", FocusIcon)
export const Glow = icon("Glow", Sun02Icon)
export const ImageAdd = icon("ImageAdd", ImageAdd01Icon)
export const Layers = icon("Layers", Layers01Icon)
export const Link = icon("Link", Link01Icon)
export const Noise = icon("Noise", CellsIcon)
export const Outline = icon("Outline", StrokeCenterIcon)
export const Prism = icon("Prism", PrismIcon)
export const Rainbow = icon("Rainbow", RainbowIcon)
export const Repeat = icon("Repeat", RepeatIcon)
export const ScaleUp = icon("ScaleUp", ArrowExpandDiagonal01Icon)
export const TextColor = icon("TextColor", TextColorIcon)
export const TextPlain = icon("TextPlain", TextIcon)
export const Transparency = icon("Transparency", TransparencyIcon)
export const VideoAdd = icon("VideoAdd", Video01Icon)

// the dock's tools and a layer's switches (the canvas's bottom panel)
export const PenTool = icon("PenTool", PenTool03Icon)
export const Mask = icon("Mask", LayerMask01Icon)
export const Lock = icon("Lock", LockIcon)
export const Unlock = icon("Unlock", SquareUnlock02Icon)
export const VideoReplay = icon("VideoReplay", VideoReplayIcon)
export const PlaySquare = icon("PlaySquare", PlaySquareIcon)
export const Extrude = icon("Extrude", EraserIcon)
export const CursorText = icon("CursorText", CursorTextIcon)
export const Clock = icon("Clock", Clock01Icon)
export const Hash = icon("Hash", HashIcon)
export const Duplicate = icon("Duplicate", Copy01Icon)
export const Route = icon("Route", Route01Icon)
export const Target = icon("Target", Target02Icon)
export const Sharpen = icon("Sharpen", SparkleIcon)

// glyphs Hugeicons has no word for, drawn the same way (a 24 grid, round 1.5 px strokes)
const g = (tag: string, a: Record<string, string>, k: number) => [tag, { ...a, stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: String(k) }] as const
const glyph = (...parts: [string, Record<string, string>][]) => parts.map(([tag, a], k) => g(tag, a, k)) as unknown as IconSvgElement
export const Halftone = icon("Halftone", glyph(["circle", { cx: "8", cy: "8", r: "3" }], ["circle", { cx: "16", cy: "8", r: "3" }], ["circle", { cx: "8", cy: "16", r: "3" }], ["circle", { cx: "16", cy: "16", r: "3" }]))
export const Dither = icon("Dither", glyph(["rect", { x: "3.5", y: "3.5", width: "17", height: "17", rx: "3.5" }], ["path", { d: "M8 8h.01M12 8h.01M16 8h.01M10 12h.01M14 12h.01M8 16h.01M12 16h.01M16 16h.01" }]))
export const Shadow = icon("Shadow", glyph(["rect", { x: "3.5", y: "3.5", width: "13", height: "13", rx: "2.5" }], ["path", { d: "M20.5 8v10a2.5 2.5 0 0 1-2.5 2.5H8" }]))
export const Glass = icon("Glass", glyph(["rect", { x: "3.5", y: "3.5", width: "17", height: "17", rx: "4.5" }], ["path", { d: "M7.5 12.5c0-2.8 2.2-5 5-5" }]))
export const Roughen = icon("Roughen", glyph(["path", { d: "M5 7.5c1-.9 2-.9 3 0s2 .9 3 0 2-.9 3 0 2 .9 3 0c1.6 1 1.6 2 .8 3s-.8 2 0 3 .8 2-.8 3c-1-.9-2-.9-3 0s-2 .9-3 0-2-.9-3 0-2 .9-3 0c-1.6-1-1.6-2-.8-3s.8-2 0-3-.8-2 .8-3Z" }]))
export const Blobby = icon("Blobby", glyph(["path", { d: "M7.2 5.6c2.1-1.6 4.4-.3 6 .6 1.8 1 4.9.4 5.9 2.6.9 2-1.3 3.1-.8 4.8.5 1.8 1.1 4-1.3 5-2.3.9-3.5-1-5.6-.9-2.3.1-4.6 1.8-6.3-.2-1.6-1.9.4-3.6.1-5.4-.4-2.2-.6-4.9 2-6.5Z" }]))
export const Chroma = icon("Chroma", glyph(["circle", { cx: "9.5", cy: "12", r: "6" }], ["circle", { cx: "14.5", cy: "12", r: "6" }]))
export const GlowRings = icon("GlowRings", glyph(["circle", { cx: "12", cy: "12", r: "8.5" }], ["circle", { cx: "12", cy: "12", r: "5.5" }], ["circle", { cx: "12", cy: "12", r: "2.5" }]))
export const BlendSquares = icon("BlendSquares", glyph(["rect", { x: "3.5", y: "3.5", width: "11", height: "11", rx: "2" }], ["rect", { x: "9.5", y: "9.5", width: "11", height: "11", rx: "2" }]))
export const Counter = icon("Counter", glyph(["rect", { x: "3.5", y: "5", width: "7", height: "14", rx: "2.5" }], ["rect", { x: "13.5", y: "5", width: "7", height: "14", rx: "2.5" }], ["path", { d: "M3.5 12h7M13.5 12h7" }]))

export const Folder = icon("Folder", Folder01Icon)
export const FolderPlus = icon("FolderPlus", FolderAddIcon)
export const FolderOpen = icon("FolderOpen", FolderOpenIcon)
export const FileDraft = icon("FileDraft", FileEditIcon)

// the AIs the chat can talk to, and Home's chat box, sort and profile
export const ClaudeMark = icon("ClaudeMark", ClaudeIcon)
export const OpenAiMark = icon("OpenAiMark", ChatGptIcon)
export const GeminiMark = icon("GeminiMark", GoogleGeminiIcon)
export const RouterMark = icon("RouterMark", Router01Icon)
export const FolderCode = icon("FolderCode", FolderCodeIcon)
export const SortDown = icon("SortDown", SortByDown02Icon)
export const SortUp = icon("SortUp", SortByUp02Icon)
export const UserCircle = icon("UserCircle", UserCircleIcon)
export const Computer = icon("Computer", ComputerIcon)
