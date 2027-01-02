<?php

namespace App\Console\Commands;

use App\Models\ReminderDispatch;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class PruneNotificationsCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'notifications:prune
        {--days=90 : Delete read notifications older than this many days}
        {--dispatch-days=180 : Delete reminder dispatch logs older than this many days}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Prune old read notifications and aged reminder dispatch records.';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $days = max(1, (int) $this->option('days'));
        $dispatchDays = max(1, (int) $this->option('dispatch-days'));

        $deletedNotifications = DB::table('notifications')
            ->whereNotNull('read_at')
            ->where('read_at', '<', now()->subDays($days))
            ->delete();

        $deletedDispatches = ReminderDispatch::where('sent_at', '<', now()->subDays($dispatchDays))
            ->delete();

        $summary = "Pruned {$deletedNotifications} read notifications (> {$days}d) and {$deletedDispatches} reminder dispatches (> {$dispatchDays}d).";
        Log::info($summary);
        $this->info($summary);

        return self::SUCCESS;
    }
}
