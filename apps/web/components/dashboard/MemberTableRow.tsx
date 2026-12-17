import { PersonAvatar } from "@/components/dashboard/PersonAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import {
  furthestStageLabel,
  groupsLabel,
  morePendingLabel,
} from "@/lib/dashboard/member-status";
import { needsAttentionAfter, needsHelp, people } from "@/lib/dashboard/terms";
import type { Member } from "@/lib/dashboard/types";

interface MemberTableRowProps {
  member: Member;
  onSelect: (id: string) => void;
  /** Show Signed up as the first column, with the full date. */
  showJoined?: boolean;
  /** Joined recently: shows a soft "New" tag beside the name. */
  isNew?: boolean;
}

export function MemberTableRow({
  member,
  onSelect,
  showJoined = false,
  isNew = false,
}: MemberTableRowProps) {
  const more = morePendingLabel(member);

  return (
    <TableRow
      className="cursor-pointer hover:bg-accent/50"
      onClick={() => onSelect(member.id)}
    >
      {showJoined ? (
        <TableCell className="whitespace-nowrap text-muted-foreground">
          {member.joinedOn}
        </TableCell>
      ) : null}
      <TableCell>
        <div className="flex items-center gap-3">
          <PersonAvatar name={member.name} src={member.avatarUrl} />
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
        className="max-w-56 truncate text-sm"
        title={member.groups.join(", ") || undefined}
      >
        <span className={member.groups.length ? undefined : "text-muted-foreground"}>
          {groupsLabel(member.groups)}
        </span>
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" size="lg">
            {furthestStageLabel(member.furthestStage)}
          </Badge>
          {more ? (
            <span className="text-muted-foreground text-xs">{more}</span>
          ) : null}
          {member.needsAttentionCount ? (
            <span className="flex items-center gap-1 font-medium text-destructive text-xs">
              {more ? (
                <span aria-hidden className="font-normal text-muted-foreground">
                  ·
                </span>
              ) : null}
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-destructive" />
              {member.needsAttentionCount} {needsAttentionAfter(member.needsAttentionCount)}
            </span>
          ) : null}
          {member.needsHelp ? (
            <Badge variant="warning">{needsHelp.needsHelp.label}</Badge>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="text-right">
        <Button
          size="sm"
          aria-label={`View ${member.name}`}
          aria-haspopup="dialog"
        >
          View
        </Button>
      </TableCell>
    </TableRow>
  );
}
