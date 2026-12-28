// Package validation defines how the domain packages report invalid input.
package validation

import (
	"fmt"
	"unicode/utf8"
)

// Code states why an input was rejected. Clients translate it.
type Code string

const (
	Required     Code = "required"
	TooShort     Code = "too_short"
	TooLong      Code = "too_long"
	OutOfRange   Code = "out_of_range"
	UnknownValue Code = "unknown_value"
	// Taken means the value must be unique and is already in use.
	Taken Code = "taken"
	// Stale means the input refers to something that no longer exists.
	Stale Code = "stale"
	// InvalidURL means the input is no address that can be used here.
	InvalidURL Code = "invalid_url"
	// UnsupportedFile means an upload has none of the accepted formats.
	UnsupportedFile Code = "unsupported_file"
)

// Error describes an invalid input in one field.
type Error struct {
	Field string
	Code  Code
	// Limit is the violated minimum or maximum, if the code refers to one.
	Limit int
}

func (e *Error) Error() string { return fmt.Sprintf("%s: %s", e.Field, e.Code) }

// New creates an Error without a limit.
func New(field string, code Code) error { return &Error{Field: field, Code: code} }

// MaxLength reports TooLong if value has more than limit characters.
func MaxLength(field, value string, limit int) error {
	if utf8.RuneCountInString(value) > limit {
		return &Error{Field: field, Code: TooLong, Limit: limit}
	}
	return nil
}

// Range reports OutOfRange unless value is between 0 and limit.
func Range(field string, value, limit int) error {
	if value < 0 || value > limit {
		return &Error{Field: field, Code: OutOfRange, Limit: limit}
	}
	return nil
}
