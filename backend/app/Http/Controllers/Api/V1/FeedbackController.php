<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\BaseController;
use App\Models\Contact;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;

class FeedbackController extends BaseController
{
    /**
     * Store user feedback submission.
     */
    public function store(Request $request)
    {
        $normalized = [
            'type' => $request->input('type', 'general'),
            'rating' => $request->input('rating') ?? $request->input('details.rating'),
            'subject' => $request->input('subject'),
            'message' => $request->input('message') ?? $request->input('details.description'),
        ];

        $validator = Validator::make($normalized, [
            'type' => 'nullable|string|max:50',
            'rating' => 'nullable|integer|min:1|max:5',
            'subject' => 'nullable|string|max:255',
            'message' => 'nullable|string|max:2000',
        ]);

        if ($validator->fails()) {
            return $this->sendValidationError($validator->errors()->toArray());
        }

        $data = $validator->validated();
        if (empty($data['message']) && empty($data['rating'])) {
            return $this->sendValidationError([
                'message' => ['Please provide feedback details or a rating.'],
            ]);
        }

        $user = Auth::guard('sanctum')->user();
        $messageText = $data['message'] ?: ('Rated ' . $data['rating'] . '/5');

        $feedbackType = $data['type'] ?? 'general';
        $subject = $data['subject']
            ?? ('User Feedback (' . $feedbackType . ')' . (isset($data['rating']) ? " - {$data['rating']}/5" : ''));

        try {
            $record = Contact::create([
                'name' => $user?->name ?? 'Guest User',
                'email' => $user?->email ?? 'guest@arbitercoffeeshop.com',
                'inquiry_type' => 'feedback',
                'subject' => $subject,
                'message' => $messageText,
                'status' => 'pending',
            ]);

            return $this->sendCreated($record, 'Thank you for your feedback!');
        } catch (\Throwable $e) {
            Log::info('User feedback recorded to log', ['user_id' => $user?->id, 'feedback' => $data]);
            return $this->sendCreated($data, 'Thank you for your feedback!');
        }
    }

    /**
     * Return aggregate feedback statistics.
     */
    public function stats()
    {
        $count = Contact::where('inquiry_type', 'feedback')->count();
        return $this->sendResponse([
            'total_submissions' => $count,
        ], 'Feedback statistics retrieved');
    }
}
