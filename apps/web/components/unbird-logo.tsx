import { cn } from "@/lib/cn";

/** The Unbird bird mark, as on unbird.io: drawn in the text colour, its eye in the page colour. */
export function UnbirdMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 410 290" role="img" aria-label="Unbird" className={cn("h-5 w-auto shrink-0", className)} fill="currentColor">
      <g transform="matrix(1,0,0,1,-12376.115183,-780.293949)">
        <g transform="matrix(0.932243,0,0,0.932243,6825.129585,-1111.99566)">
          <path transform="matrix(-0.584078,0,0,0.584078,6884.877574,1478.454438)" d="M1442.003,1476L1244,1476C1309.431,1462.047 1434.05,1449.364 1442,1305.69L1442,1094.997C1442,1011.603 1509.603,944 1592.997,944L1593,944L1593,1325.003C1593,1408.397 1525.397,1476 1442.003,1476Z" />
          <path transform="matrix(0.584078,0,0,0.523314,5294.954744,1570.276274)" d="M1487,1415C1459.47,1415 1406.732,1404.212 1383.099,1375.318C1432.584,1375.115 1481.383,1388.672 1487,1266.361L1487,1094.999C1487,1054.952 1502.909,1016.544 1531.227,988.227C1559.544,959.909 1597.952,944 1637.999,944L1638,1264C1638,1347.395 1570.395,1415 1487,1415Z" />
          <path transform="matrix(-0.584078,0,0,0.584078,6576.969417,573.61276)" d="M693,3024C549.911,3024.063 556.943,2911.687 441,2911C356.632,2910.5 313,2911 313,2911C313,2911 377.055,2924.878 413.028,2977.308C432.572,3005.875 464.919,3023 499.532,3023.104C576.136,3023.443 666.467,3023.977 693,3024Z" />
          <circle transform="matrix(-0.758629,0.224778,0.224778,0.758629,8289.07034,-656.610604)" cx="3467.5" cy="2863.5" r="8.5" style={{ fill: "var(--logo-eye, var(--canvas))" }} />
        </g>
      </g>
    </svg>
  );
}

/** Mark and name together, for the login pages. */
export function UnbirdLogo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 text-fg", className)}>
      <UnbirdMark className="h-6" />
      <span className="font-head text-[17px] leading-none">Unbird</span>
    </span>
  );
}
