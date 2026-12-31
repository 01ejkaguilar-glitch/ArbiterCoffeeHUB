<?php

namespace App\Console\Commands;

use App\Services\ReminderService;
use Illuminate\Console\Command;

class DispatchRemindersCommand extends Command
{
    protected $signature = 'reminders:dispatch {--scope=all : Reminder scope (all, daily, frequent)}';

    protected $description = 'Dispatch deduplicated customer and staff reminder notifications';

    public function handle(ReminderService $reminders): int
    {
        $scope = (string) $this->option('scope');
        if (!in_array($scope, ['all', 'daily', 'frequent'], true)) {
            $this->error("Invalid scope \"{$scope}\". Expected one of: all, daily, frequent.");

            return self::FAILURE;
        }

        $stats = $reminders->dispatchScheduledReminders($scope);

        $this->info("Reminders dispatched (scope={$stats['scope']}, total={$stats['total_sent']}):");
        $this->line(sprintf(
            '  VIP birth-month: %d | VIP expiring: %d | Loyalty expiring: %d | Featured origins: %d',
            $stats['vip_birth_month'],
            $stats['vip_expiring'],
            $stats['loyalty_expiring'],
            $stats['featured_origins'],
        ));
        $this->line(sprintf(
            '  Shifts: %d | Tasks: %d | Low-stock digest: %d | Unattended orders: %d',
            $stats['shift_reminders'],
            $stats['task_reminders'],
            $stats['low_stock_digest'],
            $stats['unattended_orders'],
        ));

        return self::SUCCESS;
    }
}
