export type IssueSeverity = "critical" | "high" | "medium" | "low";
export type IssueCategory = "defect" | "recommendation";

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AuditIssue {
  id: string;
  rule: string;
  category: IssueCategory;
  severity: IssueSeverity;
  selector: string;
  message: string;
  reasoning: string;
  suggestedFix: string;
  viewport: string;
  bounds?: BoundingBox;
  evidence?: Record<string, string | number | boolean | string[]>;
}

export interface DesignTokens {
  colors: string[];
  backgroundColors: string[];
  fontFamilies: string[];
  fontSizes: string[];
  borderRadii: string[];
  spacingValues: string[];
}

export interface ViewportSpec {
  name: string;
  width: number;
  height: number;
}

export interface LayoutLensConfig {
  viewports: ViewportSpec[];
  spacingBasePx: number;
  maxFontFamilies: number;
  maxBorderRadii: number;
  maxColors: number;
  maxButtonHeightDeltaPx: number;
  runAccessibility: boolean;
  annotate: boolean;
  outputDir: string;
  timeoutMs: number;
  chromePath?: string;
}

export interface DomSnapshotElement {
  selector: string;
  tag: string;
  text: string;
  bounds: BoundingBox;
  overflow: string;
  scrollWidth: number;
  clientWidth: number;
  scrollHeight: number;
  clientHeight: number;
  fontFamily: string;
  fontSizePx: number;
  lineHeightPx: number;
  color: string;
  backgroundColor: string;
  borderRadius: string;
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  marginTop: number;
  marginBottom: number;
  isInteractive: boolean;
  isVisible: boolean;
}

export interface DomSnapshot {
  viewport: ViewportSpec;
  documentScrollWidth: number;
  documentClientWidth: number;
  elements: DomSnapshotElement[];
}

export interface AccessibilityViolationSummary {
  id: string;
  impact: string | null | undefined;
  description: string;
  help: string;
  helpUrl: string;
  selectors: string[];
}

export interface ScanReport {
  tool: string;
  version: string;
  url: string;
  scannedAt: string;
  durationMs: number;
  viewports: ViewportSpec[];
  score: number;
  summary: {
    total: number;
    defects: number;
    recommendations: number;
    bySeverity: Record<IssueSeverity, number>;
  };
  tokens: DesignTokens;
  issues: AuditIssue[];
  artifacts: {
    baselineScreenshot?: string;
    annotatedScreenshot?: string;
  };
}

export interface CompareResult {
  baselinePath: string;
  currentPath: string;
  diffPath: string;
  width: number;
  height: number;
  totalPixels: number;
  diffPixels: number;
  diffPercent: number;
  threshold: number;
  passed: boolean;
}
