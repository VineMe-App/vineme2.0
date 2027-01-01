import { ChevronRightIcon } from "lucide-react";
import { IconAction } from "@/components/dashboard/IconAction";
import { PersonAvatar } from "@/components/dashboard/PersonAvatar";
import { FurthestStageBadge } from "@/components/dashboard/StageBadge";
import { Badge } from "@/components/ui/badge";
import { TableCell, TableRow } from "@/components/ui/table";
import { needsHelp, people } from "@/lib/dashboard/terms";
import type { Member } from "@/lib/dashboard/types";

interface MemberTableRowProps {
  member: Member;
  onSelect: (id: string) => void;
  /** Joined recently: shows a soft "New" tag beside the name. */
  isNew?: boolean;
}

export function MemberTableRow({
  member,
  onSelect,
  isNew = false,
}: MemberTableRowProps) {
  return (
    <TableRow
      className="cursor-pointer hover:bg-accent/50"
      onClick={() => onSelect(member.id)}
    >
      <TableCell className="whitespace-nowrap text-muted-foreground">
        {member.joinedOn}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-3">
          <PersonAvatar
            personId={member.id}
            name={member.name}
            src={member.avatarUrl}
          />
          <div className="flex items-center gap-2">
            <p className="font-medium text-foreground">{member.name}</p>
            {isNew ? (
              <Badge className="border-transparent bg-primary/10 text-[color-mix(in_srgb,var(--primary)_70%,black)]">
                {people.new.label}
              </Badge>
            ) : null}
          </div>
        </div>
      </TableCell>
      <TableCell>
        <Badge variant="secondary" size="lg">
          {member.role}
        </Badge>
      </TableCell>
      <TableCell
        title={
          member.groups
            ? member.groups.join(", ") || undefined
            : "This will appear once the latest database update is live."
        }
      >
        {member.groups ? (
          <Count value={member.groups.length} />
        ) : (
          <span className="text-muted-foreground">
            <span aria-hidden>–</span>
            <span className="sr-only">Not available yet</span>
          </span>
        )}
      </TableCell>
      <TableCell>
        <Count value={member.pendingRequests} />
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-1.5">
          <FurthestStageBadge stage={member.furthestStage} />
          {member.needsHelp ? (
            <Badge variant="warning" size="lg">
              {needsHelp.needsHelp.label}
            </Badge>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="text-right">
        <IconAction
          size="row"
          tooltip="View"
          label={`View ${member.name}`}
          aria-haspopup="dialog"
        >
          <ChevronRightIcon aria-hidden />
        </IconAction>
      </TableCell>
    </TableRow>
  );
}

/** A count, faded when it's 0 so the rows with something in them stand out. */
function Count({ value }: { value: number }) {
  return (
    <span className={value ? "font-medium" : "text-muted-foreground"}>{value}</span>
  );
}
