package admin

import (
	"errors"
	"net/http"
	"testing"
	"time"

	"github.com/schware/aidev-KEDP001/b-go-end/internal/store"
)

func TestIssues(t *testing.T) {
	since := time.Date(2026, 10, 24, 21, 0, 3, 0, time.UTC)
	st := &fakeStore{}
	x := newHarness(t, st)
	token := x.login()
	for _, c := range []struct {
		name   string
		issues []store.Issue
		want   string
	}{
		{"이슈 없음", nil, `{"issues":[]}`},
		{"오류와 값 없음", []store.Issue{
			{ID: "a", Name: "금리", Source: "ecos", SourceName: "ECOS", Failed: true, ErrorCode: ptr("INFO-100"), Since: &since},
			{ID: "b", Name: "인구", Source: "kosis", SourceName: "KOSIS", NoValue: true},
		}, `{"issues":[` +
			`{"id":"a","name":"금리","source":"ecos","source_name":"ECOS","failed":true,"no_value":false,"error_code":"INFO-100","since":"2026-10-25T06:00:03+09:00"},` +
			`{"id":"b","name":"인구","source":"kosis","source_name":"KOSIS","failed":false,"no_value":true,"error_code":null,"since":null}]}`},
	} {
		st.issues = c.issues
		res := x.do(http.MethodGet, "/api/admin/issues", "", allowedAddr, token)
		if res.code != http.StatusOK || res.body != c.want {
			t.Errorf("%s: got %d %s\nwant %s", c.name, res.code, res.body, c.want)
		}
	}
	// DB 오류의 내용은 화면에 주지 않는다.
	st.err = errors.New("db detail")
	if res := x.do(http.MethodGet, "/api/admin/issues", "", allowedAddr, token); res.code != http.StatusInternalServerError ||
		res.body != `{"error":"internal error"}` {
		t.Errorf("db error: got %d %s", res.code, res.body)
	}
}
